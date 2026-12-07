# -*- coding: utf-8 -*-
"""稿见 · 轻量后端：静态托管 + TokenDance 代理（key 只存在服务端，浏览器不接触）

用法：
  1. 把你的 TokenDance key 粘到同目录 key.txt（一行纯文本）
  2. python server.py   →  浏览器打开 http://127.0.0.1:8765/
  3. 前端设置里"API 地址 / Key"都留空 = 自动走本机后端（免填、免暴露）

本机启动：双击“打开稿见.cmd”。部署可通过 GAOJIAN_HOST 和 PORT 配置监听地址。
"""
import html as html_mod
import ipaddress
import json
import os
import re
import socket
import socketserver
import tempfile
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from http.server import SimpleHTTPRequestHandler

from team_store import DEFAULT_DISCIPLINE, InputError, TeamStore

HERE = os.path.dirname(os.path.abspath(__file__))
PORT = int(os.environ.get('PORT', '8765'))
UPSTREAM = 'https://tokendance.space/gateway/v1'
ARCHIVE_DIR = os.path.join(HERE, 'archive')
COLLECTION_DIR = os.path.join(HERE, 'collection')
LIBRARY_DIR = os.path.join(HERE, 'library')
DEFAULT_CORPUS_DIR = os.path.join(HERE, 'local_corpus')
CORPUS_CFG_FILE = os.path.join(LIBRARY_DIR, 'corpus_folder.json')
STORE = TeamStore(LIBRARY_DIR)

_key_file = os.path.join(HERE, 'key.txt')
KEY = os.environ.get('TOKENDAC_KEY', '')
if not KEY and os.path.exists(_key_file):
    with open(_key_file, 'r', encoding='utf-8-sig') as f:
        KEY = f.read().strip()

# 第二把 key：专供「AI 帮写」agent 与主编调用（/api/assist/* 路由）。
# key2.txt 不存在时回落主 key，行为与以前一致。
_key2_file = os.path.join(HERE, 'key2.txt')
KEY2 = os.environ.get('TOKENDAC_ASSIST_KEY', '')
if not KEY2 and os.path.exists(_key2_file):
    with open(_key2_file, 'r', encoding='utf-8-sig') as f:
        KEY2 = f.read().strip()
if not KEY2:
    KEY2 = KEY

from review_engine import ReviewJobManager
REVIEW_MGR = ReviewJobManager(UPSTREAM, lambda slot='main': KEY2 if slot == 'assist' else KEY, ARCHIVE_DIR)


def _coll_summary(d):
    """藏稿阁卡片摘要：取意见书前两条「问题」描述，退回首条普通发言"""
    try:
        for m in d.get('messages', []):
            if isinstance(m, dict) and m.get('report') and isinstance(m.get('data'), dict):
                parts = []
                for i in (m['data'].get('issues') or []):
                    if isinstance(i, dict) and i.get('problem'):
                        parts.append(str(i['problem']).strip())
                    if len(parts) >= 2:
                        break
                return '　'.join(p for p in parts if p)[:96]
        for m in d.get('messages', []):
            if isinstance(m, dict) and m.get('text') and not m.get('chip') and not m.get('report'):
                return str(m['text']).strip()[:96]
    except Exception:
        pass
    return ''


_FAKE_IP_NET = ipaddress.ip_network('198.18.0.0/15')


def _is_public_host(hostname):
    """防止元数据抓取访问本机或内网地址（兼容 Clash/TUN 等代理的 198.18.0.0/15 Fake-IP）。"""
    if not hostname or hostname.lower() in ('localhost', '127.0.0.1', '::1') or hostname.lower().endswith('.local'):
        return False
    try:
        infos = socket.getaddrinfo(hostname, None)
    except OSError:
        return False
    for info in infos:
        ip_str = info[4][0].split('%')[0]
        try:
            ip = ipaddress.ip_address(ip_str)
        except ValueError:
            return False
        if ip.version == 4 and ip in _FAKE_IP_NET:
            continue
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
            return False
    return True


class _PublicRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        target = urllib.parse.urlsplit(newurl)
        if target.scheme not in ('http', 'https') or not _is_public_host(target.hostname):
            raise ValueError('拒绝跳转至非公开网络地址')
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def _fetch_text(url, accept='text/html,application/json;q=0.9,*/*;q=0.8', limit=131072, timeout=10):
    parts = urllib.parse.urlsplit(url)
    if parts.scheme not in ('http', 'https') or not _is_public_host(parts.hostname):
        raise ValueError('仅支持抓取公开网络地址')
    req = urllib.request.Request(url, headers={
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) GaojianRefBot/1.0',
        'Accept': accept,
    })
    with urllib.request.build_opener(_PublicRedirectHandler()).open(req, timeout=timeout) as resp:
        raw = resp.read(limit)
        charset = resp.headers.get_content_charset() or 'utf-8'
        return raw.decode(charset, errors='replace')


def resolve_reference_meta(raw_input):
    """根据论文链接或 DOI 尽量补齐题名、作者、年份、出处与 DOI，离线或失败时优雅降级。"""
    text = (raw_input or '').strip()
    meta = {'title': '', 'author': '', 'year': '', 'venue': '', 'doi': '', 'url': ''}
    if not text:
        return {'meta': meta, 'resolved': False, 'note': '请先粘贴论文链接或 DOI。'}

    doi_match = re.search(r'(10\.\d{4,9}/[^\s"\'<>]+)', text)
    if doi_match:
        meta['doi'] = doi_match.group(1).rstrip('.,;)')
        meta['url'] = text if re.match(r'^https?://', text, re.I) else ('https://doi.org/' + meta['doi'])
    elif re.match(r'^https?://', text, re.I):
        meta['url'] = text
    else:
        return {'meta': meta, 'resolved': False, 'note': '未识别到 http(s) 链接或 DOI，请直接填写题名、作者和年份。'}

    # 1. 尝试 Crossref（DOI）
    if meta['doi']:
        try:
            api_url = 'https://api.crossref.org/works/' + urllib.parse.quote(meta['doi'], safe='/')
            data = json.loads(_fetch_text(api_url, accept='application/json'))
            msg = data.get('message') or {}
            titles = msg.get('title') or []
            if titles:
                meta['title'] = html_mod.unescape(str(titles[0])).strip()
            authors = []
            for a in (msg.get('author') or [])[:8]:
                name = ' '.join(p for p in [a.get('given', ''), a.get('family', '')] if p).strip() or a.get('name', '')
                if name:
                    authors.append(name)
            if authors:
                meta['author'] = ', '.join(authors)
            for key in ('published-print', 'published-online', 'issued', 'created'):
                dp = (msg.get(key) or {}).get('date-parts')
                if dp and dp[0] and dp[0][0]:
                    meta['year'] = str(dp[0][0])
                    break
            venues = msg.get('container-title') or []
            if venues:
                meta['venue'] = html_mod.unescape(str(venues[0])).strip()
            if msg.get('URL') and not meta['url']:
                meta['url'] = str(msg['URL'])
            if meta['title']:
                return {'meta': meta, 'resolved': True, 'note': '已通过 DOI 自动补齐题录，请核对后确认。'}
        except Exception:
            pass

    # 2. 尝试 arXiv
    arxiv_match = re.search(r'arxiv\.org/(?:abs|pdf)/(\d{4}\.\d{4,5}(?:v\d+)?)', meta['url'], re.I)
    if arxiv_match:
        aid = arxiv_match.group(1)
        try:
            xml_text = _fetch_text('https://export.arxiv.org/api/query?id_list=' + aid, accept='application/atom+xml')
            root = ET.fromstring(xml_text)
            ns = {'a': 'http://www.w3.org/2005/Atom'}
            entry = root.find('a:entry', ns)
            if entry is not None:
                t_el = entry.find('a:title', ns)
                if t_el is not None and t_el.text:
                    meta['title'] = ' '.join(t_el.text.split())
                a_els = [el.text.strip() for el in entry.findall('a:author/a:name', ns) if el.text]
                if a_els:
                    meta['author'] = ', '.join(a_els[:8])
                pub = entry.find('a:published', ns)
                if pub is not None and pub.text:
                    meta['year'] = pub.text[:4]
                meta['venue'] = 'arXiv 预印本 (' + aid + ')'
                if meta['title']:
                    return {'meta': meta, 'resolved': True, 'note': '已通过 arXiv 自动补齐题录，请核对后确认。'}
        except Exception:
            pass

    # 3. 尝试抓取网页 citation_* / og:title / <title> 元数据
    if meta['url']:
        try:
            page = _fetch_text(meta['url'])
            metas = {}
            for m in re.finditer(r'<meta\s+([^>]+)>', page, re.I):
                attrs = dict((k.lower(), html_mod.unescape(v1 or v2 or v3))
                             for k, v1, v2, v3 in re.findall(r'([\w:-]+)\s*=\s*(?:"([^"]*)"|\'([^\']*)\'|([^\s>]+))', m.group(1)))
                name = (attrs.get('name') or attrs.get('property') or '').lower()
                content = (attrs.get('content') or '').strip()
                if name and content:
                    metas.setdefault(name, []).append(content)
            meta['title'] = meta['title'] or (metas.get('citation_title') or metas.get('dc.title') or metas.get('og:title') or [''])[0]
            if not meta['title']:
                tm = re.search(r'<title[^>]*>([\s\S]*?)</title>', page, re.I)
                if tm:
                    meta['title'] = ' '.join(html_mod.unescape(tm.group(1)).split())
            if not meta['author'] and (metas.get('citation_author') or metas.get('dc.creator')):
                meta['author'] = ', '.join((metas.get('citation_author') or metas.get('dc.creator'))[:8])
            if not meta['year']:
                d_str = (metas.get('citation_publication_date') or metas.get('citation_date') or metas.get('dc.date') or [''])[0]
                ym = re.search(r'(19|20)\d{2}', d_str)
                if ym:
                    meta['year'] = ym.group(0)
            if not meta['venue']:
                meta['venue'] = (metas.get('citation_journal_title') or metas.get('citation_conference_title') or metas.get('og:site_name') or [''])[0]
            if not meta['doi'] and metas.get('citation_doi'):
                meta['doi'] = re.sub(r'^(?:https?://(?:dx\.)?doi\.org/|doi:\s*)', '', metas['citation_doi'][0], flags=re.I).strip()
            if meta['title']:
                return {'meta': meta, 'resolved': True, 'note': '已从网页元数据提取题录，请核对后确认。'}
        except Exception:
            pass

    return {'meta': meta, 'resolved': False, 'note': '未能在线抓取该链接的题录（可能离线或网站限制），已保留链接/DOI，请手动补全题名、作者与年份。'}


def _strip_html_to_paragraphs(page_html):
    """清洗 HTML 导航/脚本/样式，提取干净正文段落列表。"""
    cleaned = re.sub(r'<(script|style|noscript|svg|nav|header|footer|aside|form)[^>]*>[\s\S]*?</\1>', ' ', page_html, flags=re.I)
    cleaned = re.sub(r'<!--[\s\S]*?-->', ' ', cleaned)
    # 优先截取 <article> 或 <main> 主体区域
    main_m = re.search(r'<(?:article|main)\b[^>]*>([\s\S]*?)</(?:article|main)>', cleaned, flags=re.I)
    if main_m and len(main_m.group(1)) > 400:
        cleaned = main_m.group(1)
    blocks = re.findall(r'<(?:p|h1|h2|h3|h4|blockquote|li)\b[^>]*>([\s\S]*?)</(?:p|h1|h2|h3|h4|blockquote|li)>', cleaned, flags=re.I)
    paras = []
    seen = set()
    for blk in blocks:
        txt = re.sub(r'<[^>]+>', ' ', blk)
        txt = html_mod.unescape(txt)
        txt = ' '.join(txt.split()).strip()
        if len(txt) < 28 or txt in seen:
            continue
        seen.add(txt)
        paras.append(txt)
    if not paras:
        txt = ' '.join(html_mod.unescape(re.sub(r'<[^>]+>', ' ', cleaned)).split()).strip()
        if len(txt) >= 60:
            paras = [txt[i:i + 400] for i in range(0, min(len(txt), 4000), 400)]
    return paras


def _extract_meta_from_html(page, meta):
    """从已抓取的网页 HTML 中提取 citation_* / dc.* / og:title / <title> 元数据（零额外请求）。"""
    metas = {}
    for m in re.finditer(r'<meta\s+([^>]+)>', page, re.I):
        attrs = dict((k.lower(), html_mod.unescape(v1 or v2 or v3))
                     for k, v1, v2, v3 in re.findall(r'([\w:-]+)\s*=\s*(?:"([^"]*)"|\'([^\']*)\'|([^\s>]+))', m.group(1)))
        name = (attrs.get('name') or attrs.get('property') or '').lower()
        content = (attrs.get('content') or '').strip()
        if name and content:
            metas.setdefault(name, []).append(content)
    meta['title'] = meta.get('title') or (metas.get('citation_title') or metas.get('dc.title') or metas.get('og:title') or [''])[0]
    if not meta.get('title'):
        tm = re.search(r'<title[^>]*>([\s\S]*?)</title>', page, re.I)
        if tm:
            meta['title'] = ' '.join(html_mod.unescape(tm.group(1)).split())
    if not meta.get('author') and (metas.get('citation_author') or metas.get('dc.creator')):
        meta['author'] = ', '.join((metas.get('citation_author') or metas.get('dc.creator'))[:8])
    if not meta.get('year'):
        d_str = (metas.get('citation_publication_date') or metas.get('citation_date') or metas.get('dc.date') or [''])[0]
        ym = re.search(r'(19|20)\d{2}', d_str)
        if ym:
            meta['year'] = ym.group(0)
    if not meta.get('venue'):
        meta['venue'] = (metas.get('citation_journal_title') or metas.get('citation_conference_title') or metas.get('og:site_name') or [''])[0]
    if not meta.get('doi') and metas.get('citation_doi'):
        meta['doi'] = re.sub(r'^(?:https?://(?:dx\.)?doi\.org/|doi:\s*)', '', metas['citation_doi'][0], flags=re.I).strip()
    return meta


def fetch_article_content(raw_input):
    """单次抓取公开网页正文并同步提取题录（避免重复请求）；遇到登录墙/付费墙/离线时优雅降级。"""
    text = (raw_input or '').strip()
    meta = {'title': '', 'author': '', 'year': '', 'venue': '', 'doi': '', 'url': ''}
    paragraphs = []

    doi_match = re.search(r'(10\.\d{4,9}/[^\s"\'<>]+)', text)
    if doi_match:
        meta['doi'] = doi_match.group(1).rstrip('.,;)')
        meta['url'] = text if re.match(r'^https?://', text, re.I) else ('https://doi.org/' + meta['doi'])
    elif re.match(r'^https?://', text, re.I):
        meta['url'] = text
    else:
        return {'meta': meta, 'paragraphs': [], 'text': '', 'fetched': False, 'note': '未识别到 http(s) 链接或 DOI。'}

    fetch_url = meta['url']
    arxiv_m = re.search(r'arxiv\.org/(?:abs|pdf|html)/(\d{4}\.\d{4,5}(?:v\d+)?)', fetch_url, re.I)
    if arxiv_m:
        aid = arxiv_m.group(1)
        meta['venue'] = 'arXiv 预印本 (' + aid + ')'
        # 直接抓取 abs 页面（单次请求即同时拿齐 citation_* 题录 + 完整摘要）
        fetch_url = 'https://arxiv.org/abs/' + aid

    # 1. 单次抓取网页 HTML，同步解析题录 + 正文段落
    try:
        page = _fetch_text(fetch_url, limit=393216, timeout=12)
        _extract_meta_from_html(page, meta)
        for p in _strip_html_to_paragraphs(page)[:35]:
            if p not in paragraphs:
                paragraphs.append(p)
    except Exception:
        pass

    # 2. 若仅给 DOI 或未取到题名，补查一次 Crossref 题录
    if meta['doi'] and not meta['title']:
        res = resolve_reference_meta(meta['doi'])
        for k, v in (res.get('meta') or {}).items():
            if v and not meta.get(k):
                meta[k] = v

    full_text = '\n\n'.join(paragraphs)[:12000]
    fetched = len(full_text) >= 120
    if fetched:
        fetch_note = '已抓取公开网页正文（共提取 %d 段，%d 字符）。' % (len(paragraphs), len(full_text))
    else:
        fetch_note = '未能直接抓取该网页正文（可能需要登录、付费墙或反爬限制）；已保留题录，可直接按仅题录收录或改用上传 PDF。'
    return {'meta': meta, 'paragraphs': paragraphs, 'text': full_text, 'fetched': fetched, 'note': fetch_note}


def _norm_for_match(s):
    return re.sub(r'\s+', '', (s or '').strip()).lower()


def verify_verbatim_passage(passage, source_text):
    """硬校验：AI 摘录的原段必须逐字存在于抓取到的网页原文中（忽略空白差异）。"""
    p_norm = _norm_for_match(passage)
    s_norm = _norm_for_match(source_text)
    if len(p_norm) < 16 or not s_norm:
        return False
    return p_norm in s_norm


def distill_article_with_ai(meta, paragraphs, source_text, discipline):
    """调用上游模型把抓取到的公开文章提炼成结构化参考库草稿，并对每段做逐字防幻觉校验。"""
    fallback_passages = []
    for idx, p in enumerate(paragraphs):
        if len(p) < 90 or len(p) > 2000 or re.match(r'^(?:Title|Authors|Comments|Subjects|Cite as)\s*:', p, re.I):
            continue
        fallback_passages.append({
            'locator': '网页正文第 %d 段' % (idx + 1),
            'passage': p[:900],
            'note': '自动摘自公开网页正文，请确认是否适合作为评阅依据。',
            'tags': '',
            'verified': True,
        })
        if len(fallback_passages) >= 2:
            break

    slot_key = KEY2 or KEY
    if not slot_key or len(source_text) < 120:
        return {
            'meta': meta,
            'kind': '同行研究示例',
            'tags': '',
            'summaryNote': '',
            'passages': fallback_passages,
            'aiUsed': False,
        }

    sys_prompt = (
        '你是高校学术论文评阅室的语料整理助手。用户会提供一篇公开抓取的学术文章或评阅细则文本，'
        '请将其整理为「学科参考库」条目草稿，方便后续 AI 评审在批改学生论文时精准引用。\n'
        '严格要求：\n'
        '1. 只输出一个合法 JSON 对象，不要输出任何额外解释或 markdown 围栏以外的文字。\n'
        '2. passages 数组中选出 1 至 3 段最有审稿参考价值的原段；每条 passage 必须**逐字连续复制**自提供的原文，严禁改写、总结、翻译或用省略号拼接！\n'
        '3. kind 只能填 "评阅要求" 或 "同行研究示例"。\n'
        '4. tags 填 3-5 个简短中文或中英方法/问题关键词，逗号分隔（如：硅基采样,方差坍缩,因果推论）。\n'
        'JSON 格式：\n'
        '{"title":"","author":"","year":"","venue":"","version":"","kind":"同行研究示例","tags":"","summaryNote":"一句话说明这篇文章适合在审稿时用来说明什么","passages":[{"locator":"章节或段落位置","passage":"逐字原文片段","note":"这段原段适合用来说明什么","tags":"标签1,标签2"}]}'
    )
    user_payload = json.dumps({
        '目标学科': discipline or DEFAULT_DISCIPLINE,
        '已知题录': meta,
        '抓取正文': source_text[:9500],
    }, ensure_ascii=False)

    req_body = json.dumps({
        'model': 'qwen3.5-flash',
        'models': ['glm-5'],
        'temperature': 0.2,
        'max_tokens': 1800,
        'messages': [
            {'role': 'system', 'content': sys_prompt},
            {'role': 'user', 'content': user_payload},
        ],
    }).encode('utf-8')

    req = urllib.request.Request(UPSTREAM + '/chat/completions', data=req_body, method='POST')
    req.add_header('Content-Type', 'application/json')
    req.add_header('User-Agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Gaojian/1.0')
    req.add_header('Authorization', 'Bearer ' + slot_key)

    try:
        with urllib.request.urlopen(req, timeout=45) as resp:
            raw_resp = json.loads(resp.read().decode('utf-8'))
        content = (raw_resp.get('choices') or [{}])[0].get('message', {}).get('content', '')
        m = re.search(r'```(?:json)?\s*([\s\S]*?)```', content)
        clean = m.group(1) if m else content
        a, b = clean.find('{'), clean.rfind('}')
        parsed = json.loads(clean[a:b + 1]) if (a > -1 and b > a) else None
        if not isinstance(parsed, dict):
            raise ValueError('bad json')

        merged_meta = dict(meta)
        for k in ('title', 'author', 'year', 'venue', 'version'):
            val = parsed.get(k)
            if isinstance(val, str) and val.strip() and not merged_meta.get(k):
                merged_meta[k] = val.strip()
        if isinstance(parsed.get('title'), str) and parsed['title'].strip():
            merged_meta['title'] = parsed['title'].strip()

        kind = parsed.get('kind') if parsed.get('kind') in ('评阅要求', '同行研究示例') else '同行研究示例'
        tags = str(parsed.get('tags') or '').strip()
        summary_note = str(parsed.get('summaryNote') or '').strip()
        out_passages = []
        for idx, item in enumerate((parsed.get('passages') or [])[:3]):
            if not isinstance(item, dict):
                continue
            p_txt = str(item.get('passage') or '').strip()
            if len(p_txt) < 20:
                continue
            verified = verify_verbatim_passage(p_txt, source_text)
            out_passages.append({
                'locator': str(item.get('locator') or ('网页正文节选 %d' % (idx + 1))).strip()[:200],
                'passage': p_txt[:4000],
                'note': str(item.get('note') or summary_note).strip()[:800],
                'tags': str(item.get('tags') or tags).strip()[:200],
                'verified': verified,
            })
        if not out_passages:
            out_passages = fallback_passages
        return {
            'meta': merged_meta,
            'kind': kind,
            'tags': tags,
            'summaryNote': summary_note,
            'passages': out_passages,
            'aiUsed': True,
        }
    except Exception:
        return {
            'meta': meta,
            'kind': '同行研究示例',
            'tags': '',
            'summaryNote': '',
            'passages': fallback_passages,
            'aiUsed': False,
        }


def suggested_corpus_folders():
    """按当前运行电脑的用户主目录与磁盘动态生成可选语料路径（不写死任何个人路径）。"""
    from pathlib import Path
    home = Path.home()
    candidates = []
    seen = set()
    def add(label, path_obj):
        p = str(path_obj)
        key = p.lower()
        if key not in seen:
            seen.add(key)
            candidates.append({'label': label, 'path': p})
    docs = home / 'Documents'
    if docs.is_dir():
        add('我的文档（推荐）', docs / '稿见语料库')
    desk = home / 'Desktop'
    if desk.is_dir():
        add('桌面目录', desk / '稿见语料库')
    if os.name == 'nt' and os.path.isdir('D:\\'):
        add('D 盘独立目录', Path('D:\\稿见语料库'))
    add('稿见程序同级目录', Path(DEFAULT_CORPUS_DIR))
    return candidates


def get_local_corpus_dir():
    """读取用户配置的唯一隔离本地语料目录（未配置时返回空字符串，由用户自行指定）。"""
    if os.path.isfile(CORPUS_CFG_FILE):
        try:
            with open(CORPUS_CFG_FILE, 'r', encoding='utf-8') as f:
                cfg = json.load(f)
            if isinstance(cfg, dict) and isinstance(cfg.get('folder'), str) and cfg['folder'].strip():
                return os.path.abspath(cfg['folder'].strip())
        except Exception:
            pass
    return ''


def set_local_corpus_dir(raw_folder):
    """校验并保存唯一隔离本地语料目录；若目录尚不存在则自动创建。"""
    s = (raw_folder or '').strip()
    if not s or '\x00' in s or '..' in re.split(r'[\\/]', s):
        raise InputError('目录路径无效，请填写完整的本地文件夹路径（不支持 .. 相对跳转）。')
    p = os.path.abspath(s)
    if os.path.isfile(p):
        raise InputError('该路径是一个文件，请填写文件夹路径。')
    try:
        os.makedirs(p, exist_ok=True)
    except OSError as e:
        raise InputError('无法创建该目录，请检查权限或路径：' + str(e)) from e
    os.makedirs(LIBRARY_DIR, exist_ok=True)
    save_record(CORPUS_CFG_FILE, {'folder': p})
    return p


def parse_corpus_markdown(md_text, rel_path, default_discipline=DEFAULT_DISCIPLINE):
    """宽容解析本地 Agent 生成的标准 Markdown 语料文件，返回校验结果与结构化记录。"""
    text = (md_text or '').lstrip('\ufeff').replace('\r\n', '\n')
    meta = {}
    body = text
    fm = re.match(r'^---\s*\n([\s\S]*?)\n---\s*(?:\n|$)', text)
    if fm:
        body = text[fm.end():]
        for line in fm.group(1).split('\n'):
            line = line.strip()
            if not line or line.startswith('#') or ':' not in line:
                continue
            k, v = line.split(':', 1)
            k = k.strip().lower()
            v = v.strip()
            # 去掉行尾注释与外层引号
            v = re.sub(r'\s+#\s+.*$', '', v).strip()
            if len(v) >= 2 and ((v[0] == '"' and v[-1] == '"') or (v[0] == "'" and v[-1] == "'")):
                v = v[1:-1].strip()
            if v.startswith('[') and v.endswith(']'):
                items = [re.sub(r'^["\']|["\']$', '', x.strip()) for x in v[1:-1].split(',') if x.strip()]
                v = ','.join(x for x in items if x)
            meta[k] = v

    # 分节解析：## 适合用来说明什么 / ## 可核对原段
    note = ''
    passages = []
    sec_splits = re.split(r'(?m)^##\s+(.+?)\s*$', body)
    # sec_splits = [preamble, head1, content1, head2, content2, ...]
    for i in range(1, len(sec_splits), 2):
        sec_title = sec_splits[i].strip()
        sec_body = (sec_splits[i + 1] if i + 1 < len(sec_splits) else '').strip()
        if any(kw in sec_title for kw in ('适合', '说明', '评注', '用途')):
            note_lines = [ln.strip() for ln in sec_body.split('\n') if ln.strip() and not ln.strip().startswith('<!--')]
            note = ' '.join(note_lines)[:1200]
        elif any(kw in sec_title for kw in ('原段', '摘录', '引文', '条款')):
            # 按 ### 定位：... 拆多段；若无 ### 则整块作一段
            sub_splits = re.split(r'(?m)^###\s+(.+?)\s*$', sec_body)
            if len(sub_splits) >= 3:
                for j in range(1, len(sub_splits), 2):
                    loc_raw = sub_splits[j].strip()
                    loc = re.sub(r'^(?:定位|位置|出处|章节)[：:\s]*', '', loc_raw).strip() or loc_raw
                    blk = (sub_splits[j + 1] if j + 1 < len(sub_splits) else '').strip()
                    p_lines = [re.sub(r'^>\s?', '', ln).strip() for ln in blk.split('\n') if ln.strip() and not ln.strip().startswith('<!--')]
                    p_txt = '\n'.join(p_lines).strip()
                    if p_txt and not re.match(r'^（?无|留空|扫描版', p_txt):
                        passages.append({'locator': loc[:240], 'passage': p_txt[:5800]})
            else:
                p_lines = [re.sub(r'^>\s?', '', ln).strip() for ln in sec_body.split('\n') if ln.strip() and not ln.strip().startswith('<!--')]
                p_txt = '\n'.join(p_lines).strip()
                if p_txt and not re.match(r'^（?无|留空|扫描版', p_txt):
                    passages.append({'locator': (meta.get('locator') or '正文摘录')[:240], 'passage': p_txt[:5800]})

    title = (meta.get('title') or '').strip()
    if not title:
        h1 = re.search(r'(?m)^#\s+(.+)$', body)
        if h1:
            title = h1.group(1).strip()
    author = (meta.get('author') or '').strip()
    year = (meta.get('year') or '').strip()
    venue = (meta.get('venue') or meta.get('source') or '').strip()
    version = (meta.get('version') or '').strip()
    discipline = (meta.get('discipline') or default_discipline or DEFAULT_DISCIPLINE).strip()
    url = (meta.get('url') or '').strip()
    doi = (meta.get('doi') or '').strip()
    tags = (meta.get('tags') or '').strip()
    raw_kind = (meta.get('kind') or '同行研究示例').strip()
    kind = '评阅要求' if any(k in raw_kind for k in ('评阅', '细则', '要求', '标准')) else '同行研究示例'

    errors = []
    warnings = []
    if not title:
        errors.append('缺少必填字段 title（题名）')
    if passages and not (doi or url or venue or author):
        errors.append('包含可核对原段时，须至少填写 author / venue / url / doi 之一以便溯源')
    for idx, p in enumerate(passages):
        if not p['locator']:
            errors.append('第 %d 段原段缺少定位（章节/页码）' % (idx + 1))
    if not note:
        warnings.append('未填写“适合用来说明什么”')
    if not passages:
        warnings.append('未附可核对原段，将作为“仅题录（推荐阅读）”收录')

    return {
        'file': rel_path,
        'ok': len(errors) == 0,
        'errors': errors,
        'warnings': warnings,
        'record': {
            'title': title, 'author': author, 'year': year, 'venue': venue,
            'version': version, 'discipline': discipline, 'kind': kind,
            'url': url, 'doi': doi, 'tags': tags, 'note': note,
            'passages': passages, 'contributor': (meta.get('contributor') or '').strip(),
        },
    }


def scan_local_corpus(folder_path, default_discipline=DEFAULT_DISCIPLINE):
    """严格只读扫描唯一隔离目录内的 .md 文件（拒绝越界软链接，绝不修改任何文件）。"""
    from pathlib import Path
    root = Path(folder_path).resolve()
    if not root.exists() or not root.is_dir():
        return {'folder': str(root), 'exists': False, 'totalFiles': 0, 'validCount': 0, 'invalidCount': 0, 'items': []}
    items = []
    for fp in sorted(root.rglob('*.md')):
        if len(items) >= 200:
            break
        # 跳过隐藏目录与说明文件
        rel_parts = fp.relative_to(root).parts
        if any(part.startswith('.') for part in rel_parts):
            continue
        if fp.name.lower() == 'readme.md':
            continue
        try:
            real_fp = fp.resolve()
            if not real_fp.is_relative_to(root):
                continue
            if real_fp.stat().st_size > 512 * 1024:
                items.append({'file': '/'.join(rel_parts), 'ok': False, 'errors': ['文件超过 512KB 上限'], 'warnings': [], 'record': {'title': fp.stem, 'passages': []}})
                continue
            md_text = real_fp.read_text(encoding='utf-8-sig', errors='replace')
            items.append(parse_corpus_markdown(md_text, '/'.join(rel_parts), default_discipline))
        except Exception as e:
            items.append({'file': '/'.join(rel_parts), 'ok': False, 'errors': ['读取失败：' + str(e)], 'warnings': [], 'record': {'title': fp.stem, 'passages': []}})
    valid_count = sum(1 for x in items if x['ok'])
    return {
        'folder': str(root),
        'exists': True,
        'totalFiles': len(items),
        'validCount': valid_count,
        'invalidCount': len(items) - valid_count,
        'items': items,
    }


def save_record(path, record):
    """在同一目录替换完整记录，使同时打开或收藏的读者总能读到完整 JSON。"""
    temp_path = None
    try:
        with tempfile.NamedTemporaryFile(mode='w', encoding='utf-8',
                                         dir=os.path.dirname(path), delete=False) as f:
            temp_path = f.name
            json.dump(record, f, ensure_ascii=False)
        os.replace(temp_path, path)
    finally:
        if temp_path and os.path.exists(temp_path):
            os.remove(temp_path)


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=HERE, **kw)

    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.mjs': 'text/javascript', '.bcmap': 'application/octet-stream'}

    def parse_request(self):
        if not super().parse_request():
            return False
        origin = self.headers.get('Origin')
        if origin and origin != 'null' and origin not in {
            'http://' + self.headers.get('Host', ''), 'https://' + self.headers.get('Host', '')
        }:
            self.send_error(403)
            return False
        return True

    def end_headers(self):
        if getattr(self, 'headers', {}).get('Origin') == 'null':
            self.send_header('Access-Control-Allow-Origin', 'null')
            self.send_header('Vary', 'Origin')
        path = getattr(self, 'path', '').split('?', 1)[0]
        if path in ('/', '/index.html', '/app.css', '/library.js', '/ornaments.js', '/review-studio.js', '/revision-lab.js', '/atelier-fx.js', '/atelier-components.js'):
            self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    def send_head(self):
        path = self.path.split('?', 1)[0]
        public = path in ('/', '/index.html', '/app.css', '/library.js', '/ornaments.js', '/review-studio.js', '/revision-lab.js', '/atelier-fx.js', '/atelier-components.js', '/logo.svg',
                          '/vendor/pdf.min.mjs', '/vendor/pdf.worker.min.mjs',
                          '/vendor/mammoth.browser.min.js', '/vendor/PDF.js-LICENSE', '/vendor/Mammoth-LICENSE',
                          '/vendor/cmaps/LICENSE')
        if not public and not re.fullmatch(r'/(?:img/[\w-]+\.(?:png|webp)|audio/[\w-]+\.(?:mp3|wav|ogg)|vendor/cmaps/[\w.-]+\.bcmap)', path):
            self.send_error(404)
            return None
        if path == '/':
            self.path = '/index.html'
        return super().send_head()

    def do_GET(self):
        if self.path.split('?', 1)[0] == '/api/status':
            self._json(200, {'app': 'gaojian', 'authMode': os.environ.get('GAOJIAN_AUTH_MODE', 'local'), 'modelConfigured': bool(KEY)})
        elif self.path.startswith('/api/auth'):
            self._auth('GET')
        elif self.path.startswith('/api/library'):
            self._library('GET')
        elif self.path.startswith('/api/collection'):
            self._collection('GET')
        elif self.path.startswith('/api/review'):
            self._review('GET')
        elif self.path.startswith('/api/archive'):
            self._archive('GET')
        elif self.path.startswith('/api/'):
            self._proxy('GET')
        else:
            super().do_GET()

    def do_POST(self):
        if self.path.startswith('/api/auth'):
            self._auth('POST')
        elif self.path.startswith('/api/library'):
            self._library('POST')
        elif self.path.startswith('/api/collection'):
            self._collection('POST')
        elif self.path.startswith('/api/review'):
            self._review('POST')
        elif self.path.startswith('/api/archive'):
            self._archive('POST')
        elif self.path.startswith('/api/'):
            self._proxy('POST')
        else:
            self.send_error(404)

    def do_DELETE(self):
        if self.path.startswith('/api/library'):
            self._library('DELETE')
        elif self.path.startswith('/api/collection'):
            self._collection('DELETE')
        elif self.path.startswith('/api/archive'):
            self._archive('DELETE')
        else:
            self.send_error(404)

    def do_OPTIONS(self):
        """file:// 双击打开页面时跨域调本机后端，需放行预检"""
        self.send_response(204)
        self.send_header('Access-Control-Allow-Methods', 'GET,POST,DELETE,OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type,Authorization')
        self.send_header('Access-Control-Max-Age', '600')
        self.end_headers()

    def _json(self, code, obj):
        msg = json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(msg)))
        self.end_headers()
        self.wfile.write(msg)

    def _read_json_body(self, max_bytes=2 * 1024 * 1024):
        length = int(self.headers.get('Content-Length') or 0)
        if length < 0 or length > max_bytes:
            raise InputError('提交内容过大，请精简后再试。')
        raw = self.rfile.read(length) if length else b'{}'
        try:
            data = json.loads(raw.decode('utf-8'))
        except Exception as e:
            raise InputError('请求数据解析失败：' + str(e)) from e
        if not isinstance(data, dict):
            raise InputError('请求格式须为 JSON 对象。')
        return data

    def _resolve_teacher(self, body):
        auth = self.headers.get('Authorization', '')
        if auth.lower().startswith('bearer '):
            user = STORE.identity(auth[7:].strip())
            if user:
                return user['id'], user['name']
        name = (body.get('contributor') or '').strip() if isinstance(body, dict) else ''
        name = name[:50] or '本机评阅教师'
        return STORE.ensure_teacher(name), name

    def _auth(self, method):
        """可选院系口令登录：单机默认免登；部署设 GAOJIAN_AUTH_MODE=team 时启用口令会话。"""
        path = urllib.parse.urlparse(self.path).path
        auth_header = self.headers.get('Authorization', '')
        token = auth_header[7:].strip() if auth_header.lower().startswith('bearer ') else ''
        mode = os.environ.get('GAOJIAN_AUTH_MODE', 'local')
        if method == 'GET' and path == '/api/auth/status':
            user = STORE.identity(token) if token else None
            self._json(200, {'mode': mode, 'user': user})
            return
        if method == 'POST' and path == '/api/auth/login':
            try:
                body = self._read_json_body(4096)
                code = str(body.get('code') or '').strip()
                user = STORE.login(code) if code else None
                if not user:
                    self._json(401, {'error': {'message': '教师口令无效，请联系院系管理员核对。'}})
                    return
                self._json(200, {'ok': True, **user})
            except InputError as e:
                self._json(400, {'error': {'message': str(e)}})
            return
        if method == 'POST' and path == '/api/auth/logout':
            if token:
                STORE.logout(token)
            self._json(200, {'ok': True})
            return
        self._json(404, {'error': {'message': '未知认证接口'}})

    def _library(self, method):
        """学科参考库：独立于历史评审与我的收藏。"""
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        q = urllib.parse.parse_qs(parsed.query)

        if method == 'GET':
            if path == '/api/library':
                discipline = (q.get('discipline') or [''])[0].strip() or None
                works = STORE.works_grouped(discipline)
                verifiable_count = sum(1 for w in works if w['hasPassage'])
                self._json(200, {
                    'discipline': discipline or 'all',
                    'disciplines': STORE.disciplines(),
                    'works': works,
                    'totalWorks': len(works),
                    'verifiableWorks': verifiable_count,
                })
                return
            if path == '/api/library/fulltext':
                eid = (q.get('id') or [''])[0].strip()
                if not eid.isdigit():
                    self._json(400, {'error': {'message': '条目编号无效'}})
                    return
                ft = STORE.fulltext(int(eid))
                if ft is None:
                    self._json(404, {'error': {'message': '未找到该条目'}})
                    return
                self._json(200, {'fulltext': ft})
                return
            if path == '/api/library/local-corpus':
                folder = get_local_corpus_dir()
                presets = suggested_corpus_folders()
                if folder:
                    scanned = scan_local_corpus(folder)
                    self._json(200, {
                        'configured': True,
                        'folder': folder,
                        'exists': scanned['exists'],
                        'mdCount': scanned['totalFiles'],
                        'presets': presets,
                    })
                else:
                    self._json(200, {
                        'configured': False,
                        'folder': '',
                        'exists': False,
                        'mdCount': 0,
                        'presets': presets,
                    })
                return
            self._json(404, {'error': {'message': '未知参考库接口'}})
            return

        if method == 'DELETE':
            eid = (q.get('entryId') or q.get('id') or [''])[0].strip()
            if not eid.isdigit():
                self._json(400, {'error': {'message': '请指定有效的条目编号'}})
                return
            try:
                self._json(200, STORE.delete_entry(int(eid)))
            except InputError as e:
                self._json(400, {'error': {'message': str(e)}})
            return

        if method == 'POST':
            try:
                body = self._read_json_body()
                if path == '/api/library/resolve':
                    self._json(200, resolve_reference_meta(body.get('url', '')))
                    return
                if path == '/api/library/local-corpus/config':
                    folder = set_local_corpus_dir(body.get('folder', ''))
                    scanned = scan_local_corpus(folder)
                    self._json(200, {
                        'ok': True,
                        'folder': folder,
                        'defaultFolder': os.path.abspath(DEFAULT_CORPUS_DIR),
                        'exists': scanned['exists'],
                        'mdCount': scanned['totalFiles'],
                    })
                    return
                if path == '/api/library/local-corpus/scan':
                    raw_folder = str(body.get('folder') or '').strip()
                    folder = set_local_corpus_dir(raw_folder) if raw_folder else get_local_corpus_dir()
                    if not folder:
                        raise InputError('请先填写您要存放语料的本机文件夹路径并保存。')
                    os.makedirs(folder, exist_ok=True)
                    default_disc = str(body.get('discipline') or DEFAULT_DISCIPLINE).strip() or DEFAULT_DISCIPLINE
                    scanned = scan_local_corpus(folder, default_disc)
                    if body.get('import') is True:
                        tid, tname = self._resolve_teacher(body)
                        imported_entries = 0
                        merged_count = 0
                        import_errors = []
                        for item in scanned['items']:
                            if not item['ok']:
                                continue
                            rec = item['record']
                            owner_id = STORE.ensure_teacher(rec['contributor']) if rec.get('contributor') else tid
                            p_list = rec['passages'] if rec['passages'] else [{'locator': '', 'passage': ''}]
                            for p in p_list:
                                try:
                                    res = STORE.contribute(owner_id, {
                                        'consent': True,
                                        'discipline': rec['discipline'],
                                        'kind': rec['kind'],
                                        'title': rec['title'],
                                        'author': rec['author'],
                                        'year': rec['year'],
                                        'venue': rec['venue'],
                                        'version': rec['version'],
                                        'url': rec['url'],
                                        'doi': rec['doi'],
                                        'tags': rec['tags'],
                                        'note': rec['note'],
                                        'locator': p['locator'],
                                        'passage': p['passage'],
                                    })
                                    imported_entries += 1
                                    if res.get('merged'):
                                        merged_count += 1
                                except InputError as ie:
                                    import_errors.append(item['file'] + '：' + str(ie))
                        scanned['ok'] = True
                        scanned['importedEntries'] = imported_entries
                        scanned['mergedCount'] = merged_count
                        scanned['importErrors'] = import_errors
                        scanned['contributor'] = tname
                    else:
                        scanned['ok'] = True
                    self._json(200, scanned)
                    return
                if path == '/api/library/ingest-url':
                    raw_url = str(body.get('url') or '').strip()
                    discipline = str(body.get('discipline') or DEFAULT_DISCIPLINE).strip() or DEFAULT_DISCIPLINE
                    if not raw_url:
                        raise InputError('请提供要抓取的公开文章链接或 DOI。')
                    fetched = fetch_article_content(raw_url)
                    if not fetched['fetched']:
                        self._json(200, {
                            'ok': True,
                            'fetched': False,
                            'aiUsed': False,
                            'discipline': discipline,
                            'meta': fetched['meta'],
                            'kind': '同行研究示例',
                            'tags': '',
                            'summaryNote': '',
                            'passages': [],
                            'note': fetched['note'],
                        })
                        return
                    distilled = distill_article_with_ai(fetched['meta'], fetched['paragraphs'], fetched['text'], discipline)
                    self._json(200, {
                        'ok': True,
                        'fetched': True,
                        'discipline': discipline,
                        'note': fetched['note'] + (' AI 已提炼候选原段与标签，请核对后勾选入库。' if distilled['aiUsed'] else ' AI 暂不可用，已自动摘取正文首段供核对。'),
                        **distilled,
                    })
                    return
                if path == '/api/library/contribute':
                    tid, tname = self._resolve_teacher(body)
                    res = STORE.contribute(tid, body)
                    self._json(200, {'ok': True, 'contributor': tname, **res})
                    return
                if path == '/api/library/update':
                    eid = body.get('entryId')
                    if isinstance(eid, str) and eid.isdigit():
                        eid = int(eid)
                    self._json(200, STORE.update_entry(eid, body))
                    return
                if path == '/api/library/retrieve':
                    paper = body.get('paper') if isinstance(body.get('paper'), str) else ''
                    criteria = body.get('criteria') if isinstance(body.get('criteria'), str) else ''
                    discipline = body.get('discipline') if isinstance(body.get('discipline'), str) else None
                    self._json(200, STORE.retrieve_for_review(paper, criteria, discipline))
                    return
                if path == '/api/library/feedback':
                    if body.get('review') == 'example-preview':
                        raise InputError('演示反馈不会写入正式参考库。')
                    tid, tname = self._resolve_teacher(body)
                    stats = STORE.feedback(tid, body)
                    self._json(200, {'ok': True, 'contributor': tname, 'stats': stats})
                    return
                self._json(404, {'error': {'message': '未知参考库接口'}})
            except InputError as e:
                self._json(400, {'error': {'message': str(e)}})
            except Exception as e:
                self._json(500, {'error': {'message': '参考库处理失败：' + str(e)}})
            return

        self._json(405, {'error': {'message': '不支持的请求方法'}})

    def _archive(self, method):
        """会话存档仓库：archive/<id>.json，一次评审一份"""
        os.makedirs(ARCHIVE_DIR, exist_ok=True)
        from urllib.parse import urlparse, parse_qs
        q = parse_qs(urlparse(self.path).query)
        sid = (q.get('id') or [''])[0].strip()

        if method == 'GET' and not sid:
            # 列表：轻量（不含全文）
            items = []
            for fn in sorted(os.listdir(ARCHIVE_DIR), reverse=True):
                if not fn.endswith('.json'):
                    continue
                try:
                    with open(os.path.join(ARCHIVE_DIR, fn), 'r', encoding='utf-8') as f:
                        d = json.load(f)
                    items.append({'id': d.get('id'), 'title': d.get('title', ''),
                                  'savedAt': d.get('savedAt', ''), 'count': len(d.get('messages', []))})
                except Exception:
                    pass
            self._json(200, {'items': items})
            return

        if method == 'GET':  # 单条全文
            sid = re.sub(r'[^A-Za-z0-9_-]', '', sid)
            fp = os.path.join(ARCHIVE_DIR, sid + '.json')
            if sid and os.path.isfile(fp):
                with open(fp, 'r', encoding='utf-8') as f:
                    self._json(200, json.load(f))
            else:
                self._json(404, {'error': {'message': '存档不存在'}})
            return

        if method == 'DELETE':
            sid = re.sub(r'[^A-Za-z0-9_-]', '', sid)
            fp = os.path.join(ARCHIVE_DIR, sid + '.json')
            if sid and os.path.isfile(fp):
                os.remove(fp)
                self._json(200, {'ok': True})
            else:
                self._json(404, {'error': {'message': '存档不存在'}})
            return

        # POST：保存/更新（body 带 id 则覆盖写，否则新生成）
        try:
            d = self._read_json_body(16 * 1024 * 1024)
        except Exception as e:
            self._json(400, {'error': {'message': '存档数据解析失败：' + str(e)}})
            return
        sid = re.sub(r'[^A-Za-z0-9_-]', '', str(d.get('id') or sid or '')) \
              or ('s' + str(int(__import__('time').time() * 1000)))
        d['id'] = sid
        d['savedAt'] = __import__('time').strftime('%Y-%m-%d %H:%M:%S')
        fp = os.path.join(ARCHIVE_DIR, sid + '.json')
        try:
            save_record(fp, d)
        except OSError:
            self._json(500, {'error': {'message': '写入失败，请检查存储空间后重试'}})
            return
        self._json(200, {'ok': True, 'id': sid})

    def _collection(self, method):
        """藏稿阁：收录的评审精选。collection/<id>.json 是 archive/<id>.json 的收录副本"""
        os.makedirs(COLLECTION_DIR, exist_ok=True)
        from urllib.parse import urlparse, parse_qs
        q = parse_qs(urlparse(self.path).query)
        sid = re.sub(r'[^A-Za-z0-9_-]', '', (q.get('id') or [''])[0])

        if method == 'GET' and not sid:
            items = []
            for fn in sorted(os.listdir(COLLECTION_DIR), reverse=True):
                if not fn.endswith('.json'):
                    continue
                try:
                    with open(os.path.join(COLLECTION_DIR, fn), 'r', encoding='utf-8') as f:
                        d = json.load(f)
                    items.append({'id': d.get('id'), 'title': d.get('title', ''),
                                  'collectedAt': d.get('collectedAt', ''), 'count': len(d.get('messages', [])),
                                  'summary': _coll_summary(d)})
                except Exception:
                    pass
            self._json(200, {'items': items})
            return

        if method == 'GET':  # 单份全文
            fp = os.path.join(COLLECTION_DIR, sid + '.json')
            if sid and os.path.isfile(fp):
                with open(fp, 'r', encoding='utf-8') as f:
                    self._json(200, json.load(f))
            else:
                self._json(404, {'error': {'message': '未收录'}})
            return

        if method == 'DELETE':
            fp = os.path.join(COLLECTION_DIR, sid + '.json')
            if sid and os.path.isfile(fp):
                os.remove(fp)
                self._json(200, {'ok': True})
            else:
                self._json(404, {'error': {'message': '未收录'}})
            return

        # POST：收录 = 从 archive 复制一份到 collection（打收录时间戳）
        try:
            body = self._read_json_body(4096)
        except (InputError, ValueError) as e:
            self._json(400, {'error': {'message': str(e)}})
            return
        sid = re.sub(r'[^A-Za-z0-9_-]', '', str(body.get('id') or sid))
        src = os.path.join(ARCHIVE_DIR, sid + '.json') if sid else ''
        if not sid or not os.path.isfile(src):
            self._json(404, {'error': {'message': '原存档不存在，无法收录'}})
            return
        with open(src, 'r', encoding='utf-8') as f:
            d = json.load(f)
        d['id'] = sid
        d['collectedAt'] = __import__('time').strftime('%Y-%m-%d %H:%M:%S')
        fp = os.path.join(COLLECTION_DIR, sid + '.json')
        try:
            save_record(fp, d)
        except OSError:
            self._json(500, {'error': {'message': '写入失败，请检查存储空间后重试'}})
            return
        self._json(200, {'ok': True, 'id': sid})

    def _review(self, method):
        """后台五席评阅引擎接口：退出页面或关闭浏览器后仍可在后台跑完并自动存入 archive/。"""
        from urllib.parse import urlparse, parse_qs
        u = urlparse(self.path)
        path = u.path
        q = parse_qs(u.query)
        sid = re.sub(r'[^A-Za-z0-9_-]', '', (q.get('id') or [''])[0])

        if method == 'GET' and path == '/api/review/jobs':
            self._json(200, {'items': REVIEW_MGR.list_jobs()})
            return
        if method == 'GET' and path == '/api/review/job':
            if not sid:
                self._json(400, {'error': {'message': '缺少任务 id'}})
                return
            job = REVIEW_MGR.get_job(sid)
            if not job:
                self._json(404, {'error': {'message': '未找到该后台任务'}})
                return
            self._json(200, job)
            return

        if method == 'POST':
            try:
                body = self._read_json_body(2 * 1024 * 1024)
            except (InputError, ValueError) as e:
                self._json(400, {'error': {'message': str(e)}})
                return
            if path == '/api/review/start':
                try:
                    summary = REVIEW_MGR.start(body)
                except ValueError as e:
                    self._json(400, {'error': {'message': str(e)}})
                    return
                self._json(200, {'ok': True, 'job': summary})
                return
            if path == '/api/review/early':
                tid = re.sub(r'[^A-Za-z0-9_-]', '', str(body.get('id') or sid))
                res = REVIEW_MGR.request_early(tid)
                if not res:
                    self._json(404, {'error': {'message': '任务不存在或已结束'}})
                    return
                self._json(200, {'ok': True, 'job': res})
                return
            if path == '/api/review/cancel':
                tid = re.sub(r'[^A-Za-z0-9_-]', '', str(body.get('id') or sid))
                res = REVIEW_MGR.cancel(tid)
                if not res:
                    self._json(404, {'error': {'message': '任务不存在'}})
                    return
                self._json(200, {'ok': True, 'job': res})
                return
        self.send_error(404)

    def log_message(self, fmt, *args):  # 安静一点
        pass

    # ---- 代理：透传方法/请求体/流式响应 ----
    def _proxy(self, method):
        path = self.path
        # /api/assist/* = 第二把 key 的通道（AI 帮写 agent、主编）
        use_key2 = path.startswith('/api/assist/')
        if use_key2:
            sub = path[len('/api/assist'):]     # /api/assist/models -> /models
        else:
            sub = path[len('/api'):]            # /api/models -> /models
        url = UPSTREAM + sub
        try:
            length = int(self.headers.get('Content-Length') or 0)
        except ValueError:
            self._json(400, {'error': {'message': '无效请求长度'}})
            return
        if length < 0 or length > 16 * 1024 * 1024:
            self._json(413, {'error': {'message': '请求过大，请分章节提交。'}})
            return
        body = self.rfile.read(length) if length else None

        req = urllib.request.Request(url, data=body, method=method)
        req.add_header('Content-Type', 'application/json')
        slot_key = KEY2 if use_key2 else KEY
        if slot_key:
            req.add_header('Authorization', 'Bearer ' + slot_key)
        try:
            resp = urllib.request.urlopen(req, timeout=300)
        except urllib.error.HTTPError as e:
            resp = e                            # 4xx/5xx 也原样透传
        except Exception as e:
            self.send_response(502)
            msg = json.dumps({'error': {'message': '后端转发失败：' + str(e)}}).encode()
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(msg)))
            self.end_headers()
            self.wfile.write(msg)
            return

        self.send_response(resp.status if hasattr(resp, 'status') else resp.getcode())
        ct = resp.headers.get('Content-Type', 'application/json')
        self.send_header('Content-Type', ct)
        self.send_header('Cache-Control', 'no-cache')
        self.end_headers()
        try:
            while True:
                chunk = resp.read(1024)
                if not chunk:
                    break
                self.wfile.write(chunk)
                self.wfile.flush()
        except (BrokenPipeError, ConnectionAbortedError):
            pass          # 客户端断开（停止生成）属正常
        finally:
            resp.close()


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


if __name__ == '__main__':
    import sys
    import webbrowser

    url = 'http://127.0.0.1:%d/' % PORT
    open_browser = '--open' in sys.argv
    if open_browser:
        try:
            direct = urllib.request.build_opener(urllib.request.ProxyHandler({}))
            with direct.open(url + 'api/status', timeout=0.8) as existing:
                info = json.load(existing)
                if isinstance(info, dict) and info.get('app') == 'gaojian':
                    webbrowser.open(url)
                    sys.exit(0)
        except (OSError, ValueError):
            pass
    with Server((os.environ.get('GAOJIAN_HOST', '127.0.0.1'), PORT), Handler) as srv:
        print('稿见评阅室已启动：' + url)
        if open_browser:
            webbrowser.open(url)
        try:
            srv.serve_forever()
        except KeyboardInterrupt:
            pass

"""稿见自动化回归冒烟脚本：检查后端存储、多学科/标签召回、编辑删除、误用原因反哺及前端 DOM 引用。"""
import re
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))

import server
import team_store


def test_store():
    tmp = tempfile.mkdtemp(prefix='gaojian_test_')
    st = team_store.TeamStore(tmp)

    # 1. 多学科预置
    discs = st.disciplines()
    assert '教育学与教学研究' in discs and 'AI 与社会学' in discs, discs
    edu_works = st.works_grouped('教育学与教学研究')
    soc_works = st.works_grouped('AI 与社会学')
    assert all(w['demo'] for w in edu_works + soc_works)
    assert st.retrieve_for_review('课堂互评','因果推论','教育学与教学研究') == {'verifiable': [], 'bibOnly': []}
    assert len(edu_works) == 5 and len(soc_works) == 3, (len(edu_works), len(soc_works))

    # 2. 同篇重复推荐合并 + 多师评注保留
    tid = st.ensure_teacher('张教授')
    c = st.contribute(tid, {
        'consent': True, 'discipline': 'AI 与社会学', 'kind': '同行研究示例',
        'title': '大语言模型作为社会科学合成样本的效度边界与硅基采样反思',
        'author': '沈知行, 何清远', 'year': '2025',
        'note': '也适合用来提醒学生区分模型拟合与真实田野方差。',
        'tags': '硅基采样,外推效度',
    })
    assert c['merged'] is True, c
    soc_works2 = st.works_grouped('AI 与社会学')
    w = [x for x in soc_works2 if '硅基采样' in x['title']][0]
    assert len(w['entries']) == 2, w['entries']

    # 3. 标签 + 字面混合召回 + 仅题录隔离
    ret = st.retrieve_for_review('本文使用 LLM 进行硅基采样模拟人类问卷实验', '外推效度', 'AI 与社会学', include_demo=True)
    assert len(ret['verifiable']) >= 2 and len(ret['bibOnly']) == 1, ret
    assert all(e['passage'] for e in ret['verifiable'])
    assert all(not e.get('passage') for e in ret['bibOnly'])

    # 4. 引用反馈 + 「不适用于此处」原因反哺到下一次检索
    eid = ret['verifiable'][0]['id']
    t1 = st.ensure_teacher('王教授')
    fb = st.feedback(t1, {'review': 's1', 'issue': 'i1', 'entry': eid, 'verdict': '不适用于此处', 'reason': '研究方法不同'})
    assert fb['inappropriate'] == 1, fb
    ret2 = st.retrieve_for_review('本文使用 LLM 进行硅基采样模拟人类问卷实验', '外推效度', 'AI 与社会学', include_demo=True)
    hit = [e for e in ret2['verifiable'] if e['id'] == eid][0]
    assert '研究方法不同' in hit['cautionNotes'], hit['cautionNotes']

    # 5. 编辑与删除
    st.update_entry(c['entryId'], {
        'discipline': 'AI 与社会学', 'kind': '同行研究示例',
        'title': '大语言模型作为社会科学合成样本的效度边界与硅基采样反思',
        'author': '沈知行, 何清远', 'year': '2025',
        'venue': '计算社会学开放工作论文（CC-BY 4.0）', 'version': 'v2.1',
        'note': '更新后的教师评注', 'tags': '硅基采样,方差坍缩',
    })
    st.delete_entry(c['entryId'])
    soc_works3 = st.works_grouped('AI 与社会学')
    w3 = [x for x in soc_works3 if '硅基采样' in x['title']][0]
    assert len(w3['entries']) == 1, w3['entries']

    # 正式召回允许教师新增的非演示资料，并仍隔离预置示例。
    real = st.contribute(t1, {'consent': True, 'discipline': 'AI 与社会学', 'kind': '评阅要求', 'title': '测试新增正式课程评阅细则', 'passage': '研究结论应说明样本对象与外推边界。', 'locator': '第 1 条', 'author': '测试作者', 'note': '用于测试正式条目召回', 'tags': '样本对象,外推边界'})
    formal = st.retrieve_for_review('研究样本对象与外推边界', '', 'AI 与社会学')
    assert any(e['id'] == real['entryId'] for e in formal['verifiable']), formal
    assert all(not team_store.is_demo_work(e) for e in formal['verifiable']), formal

    # 6. 口令认证流程
    code = st.new_teacher('试点管理员')
    sess = st.login(code)
    assert sess and st.identity(sess['token'])['name'] == '试点管理员'
    st.logout(sess['token'])
    assert st.identity(sess['token']) is None


    # 7. 网页正文清洗与逐字防幻觉校验
    sample_html = '<html><body><nav>首页 登录 注册</nav><article><h1>测试文章</h1><p>这是一段足够长的公开学术文章正文，用来验证 HTML 清洗器能否准确提取正文并过滤导航栏噪音。</p></article></body></html>'
    paras = server._strip_html_to_paragraphs(sample_html)
    assert len(paras) == 1 and '准确提取正文' in paras[0], paras
    assert server.verify_verbatim_passage('这是一段足够长的公开学术文章正文，用来验证 HTML 清洗器', '\n'.join(paras)) is True
    assert server.verify_verbatim_passage('这段文字是模型凭空编造出来的并不存在', '\n'.join(paras)) is False
    try:
        server._PublicRedirectHandler().redirect_request(None, None, 302, '', {}, 'http://127.0.0.1/')
        raise AssertionError('重定向防护未生效')
    except ValueError:
        pass


def test_frontend_integrity():
    html = (ROOT / 'index.html').read_text(encoding='utf-8')
    css = (ROOT / 'app.css').read_text(encoding='utf-8')
    lib_js = (ROOT / 'library.js').read_text(encoding='utf-8')
    assert 'href="app.css' in html and 'src="library.js' in html
    assert len(css) > 1000 and len(lib_js) > 1000
    ids = set(re.findall(r'\bid="([^"]+)"', html))
    inline_js = '\n'.join(re.findall(r'<script>([\s\S]*?)</script>', html))
    used = set(re.findall(r"\$\('([^']+)'\)", inline_js + '\n' + lib_js))
    missing = [i for i in used if i not in ids and not i.startswith('m_')]
    assert not missing, f'Missing DOM IDs: {missing}'


if __name__ == '__main__':
    test_store()
    test_frontend_integrity()
    print('ALL SMOKE TESTS PASSED')

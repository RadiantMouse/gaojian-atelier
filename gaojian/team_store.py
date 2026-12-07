"""院系试点的学科参考库、教师身份、文献选段与引用反馈存储（SQLite）。"""
from collections import Counter
from contextlib import contextmanager
import hashlib
import math
from pathlib import Path
import re
import secrets
import sqlite3
import time
import unicodedata
from urllib.parse import urlsplit

DEFAULT_DISCIPLINE = '教育学与教学研究'
VALID_KINDS = ('评阅要求', '同行研究示例')
KIND_ALIAS = {
    '评阅细则': '评阅要求',
    '评阅要求': '评阅要求',
    '同行研究': '同行研究示例',
    '同行研究示例': '同行研究示例',
    '方法指南': '同行研究示例',
}

SEED_RECORDS = [
    # ---- 学科 1：教育学与教学研究 ----
    {
        'discipline': '教育学与教学研究',
        'kind': '评阅要求',
        'title': '教育学实证研究论文课程评阅细则',
        'author': '教育学院研究生学术写作课程组',
        'year': '2026',
        'venue': '院系教学文件（已获课程组授权用于本室评阅）',
        'version': 'v2.1（2026年秋季修订版）',
        'url': '',
        'doi': '',
        'locator': '第 2 条 · 推论边界与证据报告',
        'passage': '单一教学班的前后测分数变化只能说明该班在观察期内的得分差异，不能据此作出排他性因果结论；若未设置对照组或控制练习效应与教师干预，结论须收窄为相关性或观察描述。凡报告问卷调查结果，均应明确给出发放份数、有效答卷数、回收率及各选项人数与比例，不得仅以“普遍认可”“多数支持”等模糊措辞替代统计数据。',
        'note': '适合用来说明：单班前后测不可作排他因果推论，以及问卷结果必须给出有效答卷数与比例。',
        'tags': '因果推论,前后测,问卷抽样,对照组',
        'contributor': '课程组（参考库初始化）',
    },
    {
        'discipline': '教育学与教学研究',
        'kind': '同行研究示例',
        'title': '同伴互评对大学生学术写作修订效果的准实验研究',
        'author': '林致远, 周明月',
        'year': '2024',
        'venue': '开放教育教学研究（CC-BY 4.0 开放获取）',
        'version': '第 18 卷第 3 期 · 定稿版',
        'url': 'https://example.org/edu-open/peer-review-quasi-exp-2024',
        'doi': '',
        'locator': '第 4.2 节 · 讨论与研究局限（第 52 页）',
        'passage': '尽管实验班终稿平均分较初稿提升 5.8 分，但对照班在相同四周内仅通过自我修改与常规讲评也获得了 2.4 分的提升。这表明，单组前后测的增益往往混杂了时间成熟、反复写作练习及评分熟悉度等因素，必须在讨论中明确区分净效应与自然进步，避免将全部变化归因于互评本身。',
        'note': '适合用来说明：为何单班前后测提分不能直接归结为“课堂互评是唯一原因”。',
        'tags': '因果推论,准实验,课堂互评,对照组',
        'contributor': '林教授',
    },
    {
        'discipline': '教育学与教学研究',
        'kind': '同行研究示例',
        'title': '高校课堂教学改革满意度问卷的抽样与报告规范',
        'author': '陈思齐',
        'year': '2025',
        'venue': '高等教育测量工作论文（作者授权院系教学使用）',
        'version': '工作论文 v1.3',
        'url': 'https://example.org/edu-open/survey-reporting-2025',
        'doi': '',
        'locator': '第 3.1 节 · 有效样本与描述统计披露（第 14 页）',
        'passage': '匿名课堂问卷若缺少有效答卷率与缺失值说明，极易因无应答偏差高估学生满意程度。规范做法是在结果部分首段报告目标人数、回收数、有效数（如 N=32，有效 29 份，有效率 90.6%），并列明“同意/非常同意”的具体频数与百分比，使读者能够独立核验结论强度。',
        'note': '适合用来说明：匿名问卷不能只写“普遍认可”，应规范报告有效答卷数和赞同比例。',
        'tags': '问卷抽样,无应答偏差,描述统计',
        'contributor': '陈教授',
    },
    {
        'discipline': '教育学与教学研究',
        'kind': '同行研究示例',
        'title': '课堂观察研究中的多源证据与编码信度检验',
        'author': '陆闻声, 许嘉宁',
        'year': '2023',
        'venue': '教学案例与方法论集刊（CC-BY 4.0 开放获取）',
        'version': '2023 年合订版',
        'url': 'https://example.org/edu-open/classroom-coding-2023',
        'doi': '',
        'locator': '第 2.3 节 · 评分量表与评分者一致性（第 28 页）',
        'passage': '即便初稿与终稿采用同一份写作评分量表，若由同一位授课教师在知晓稿件阶段的情况下连续评分，仍可能引入期待效应。建议在方法部分说明是否进行盲评、是否由两位评分者独立抽样复核并报告评分者间一致性系数。',
        'note': '适合用来说明：同一量表前后评分时，如何核查盲评与评分者信度。',
        'tags': '评分信度,盲评,期待效应',
        'contributor': '陆教授',
    },
    {
        'discipline': '教育学与教学研究',
        'kind': '同行研究示例',
        'title': '准实验教学设计中的对照组构建与混合效应分析指南',
        'author': '赵景行',
        'year': '2025',
        'venue': '教育研究方法译丛（仅收录题录，尚未上传授权原段）',
        'version': '第 2 版',
        'url': 'https://example.org/edu-open/quasi-experimental-guide-2025',
        'doi': '',
        'locator': '',
        'passage': '',
        'note': '适合用来说明：如何在真实课堂条件下设计平行对照班或等待名单对照组（推荐延伸阅读）。',
        'tags': '对照组,准实验,混合效应',
        'contributor': '林教授',
    },
    # ---- 学科 2：AI 与社会学 ----
    {
        'discipline': 'AI 与社会学',
        'kind': '评阅要求',
        'title': '计算社会科学与 AI 社会研究论文评阅细则',
        'author': '社会学系计算社会科学工作坊',
        'year': '2026',
        'venue': '院系研究生讨论班评阅标准（已获授权）',
        'version': 'v1.4（2026年春季版）',
        'url': '',
        'doi': '',
        'locator': '第 3 条 · 模型拟态与真实社会行动的区分',
        'passage': '使用大语言模型模拟人类被试或社会互动时，不得将模型在提示词约束下生成的“语言一致性”直接等同于真实人群的“社会行为规律”。稿件须明确说明模型版本、提示词敏感性检验、训练语料的文化与阶层偏向，并与真实经验调查或田野观察边界清晰切割。',
        'note': '适合用来说明：AI 社会模拟论文中，模型输出不能直接等同于真实人类社会行动，必须报告提示词敏感性与语料偏向。',
        'tags': 'AI模拟,外推效度,语料偏向,提示词敏感性',
        'contributor': '社会学系工作坊',
    },
    {
        'discipline': 'AI 与社会学',
        'kind': '同行研究示例',
        'title': '大语言模型作为社会科学合成样本的效度边界与硅基采样反思',
        'author': '沈知行, 何清远',
        'year': '2025',
        'venue': '计算社会学开放工作论文（CC-BY 4.0）',
        'version': 'v2.0 修订版',
        'url': 'https://example.org/css-open/silicon-sampling-validity-2025',
        'doi': '',
        'locator': '第 3.2 节 · 均值拟合与群体内部方差坍缩（第 19 页）',
        'passage': '即便大模型在人口学均值分布上能够逼近传统问卷调查结果，其生成回答往往呈现出显著的“方差坍缩”与“刻板印象放大”效应：弱势或边缘群体的内部异质性被抹平，模型倾向于输出教科书式的规范态度而非真实的日常矛盾与行动妥协。',
        'note': '适合用来说明：为何用 LLM 替代真实受访者（Silicon Sampling）容易出现方差坍缩与刻板印象放大。',
        'tags': '硅基采样,方差坍缩,刻板印象,AI模拟',
        'contributor': '沈教授',
    },
    {
        'discipline': 'AI 与社会学',
        'kind': '同行研究示例',
        'title': '算法管理、情感陪伴与人机社会互动研究导读',
        'author': '周安澜',
        'year': '2025',
        'venue': '数字社会学年度综述（仅收录题录，尚未上传授权原段）',
        'version': '2025 年增订版',
        'url': 'https://example.org/css-open/human-ai-sociology-review-2025',
        'doi': '',
        'locator': '',
        'passage': '',
        'note': '适合用来说明：从戈夫曼拟剧论与劳动过程理论切入分析人机互动与算法控制（推荐延伸阅读）。',
        'tags': '算法管理,人机互动,数字社会学',
        'contributor': '沈教授',
    },
]


class InputError(ValueError):
    pass


def field(data, key, limit, required=False):
    value = data.get(key, '')
    if value is None:
        value = ''
    if not isinstance(value, str) or len(value) > limit:
        raise InputError('字段格式或长度有误：' + key)
    value = value.strip()
    if required and not value:
        raise InputError('请补全必填项：' + key)
    return value


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def normalize(value):
    return ' '.join(unicodedata.normalize('NFKC', value).lower().split())


def clean_tags(raw):
    if not isinstance(raw, str):
        return ''
    parts = [p.strip() for p in re.split(r'[,，、;；\n]+', raw) if p.strip()]
    seen = []
    for p in parts[:10]:
        p = p[:24]
        if p and p not in seen:
            seen.append(p)
    return ','.join(seen)


def terms(value):
    tokens = set()
    for word in re.findall(r'[\u3400-\u9fff]+|[a-z0-9]+', normalize(value or '')):
        if '\u3400' <= word[0] <= '\u9fff':
            if len(word) == 1:
                tokens.add(word)
            else:
                tokens.update(word[i:i + 2] for i in range(len(word) - 1))
        elif len(word) > 2:
            tokens.add(word)
    return tokens.difference({'研究', '论文', '本文', '分析', '结果', '问题', 'the', 'for', 'and', 'with', 'that', 'this'})



def is_demo_work(row):
    """Bundled seed records are illustrative, not verified scholarly sources."""
    return any(row.get('title') == seed['title'] and row.get('discipline') == seed['discipline'] for seed in SEED_RECORDS) or 'example.org' in (row.get('url') or '')

class TeamStore:
    def __init__(self, directory):
        self.root = Path(directory)
        self.root.mkdir(parents=True, exist_ok=True)
        self.path = self.root / 'team.sqlite3'
        with self.db() as db:
            db.execute('PRAGMA journal_mode=WAL')
            db.executescript("""
                CREATE TABLE IF NOT EXISTS teachers(
                    id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL, credential TEXT UNIQUE);
                CREATE TABLE IF NOT EXISTS sessions(
                    token TEXT PRIMARY KEY, teacher INTEGER NOT NULL REFERENCES teachers(id), expires INTEGER NOT NULL);
                CREATE TABLE IF NOT EXISTS works(
                    id INTEGER PRIMARY KEY, title TEXT NOT NULL, author TEXT NOT NULL, year TEXT NOT NULL,
                    venue TEXT NOT NULL, url TEXT NOT NULL, doi TEXT NOT NULL, identity TEXT NOT NULL UNIQUE,
                    discipline TEXT NOT NULL DEFAULT '教育学与教学研究',
                    version TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL DEFAULT '');
                CREATE UNIQUE INDEX IF NOT EXISTS works_doi ON works(doi) WHERE doi!='';
                CREATE TABLE IF NOT EXISTS entries(
                    id INTEGER PRIMARY KEY, work INTEGER NOT NULL REFERENCES works(id), owner INTEGER NOT NULL REFERENCES teachers(id),
                    kind TEXT NOT NULL, passage TEXT NOT NULL, locator TEXT NOT NULL, note TEXT NOT NULL,
                    fulltext TEXT NOT NULL, signature TEXT NOT NULL,
                    tags TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL DEFAULT '',
                    UNIQUE(work,owner,signature));
                CREATE TABLE IF NOT EXISTS feedback(
                    teacher INTEGER NOT NULL REFERENCES teachers(id), review TEXT NOT NULL, issue TEXT NOT NULL,
                    entry INTEGER NOT NULL REFERENCES entries(id), verdict TEXT NOT NULL,
                    reason TEXT NOT NULL DEFAULT '',
                    updated_at TEXT NOT NULL DEFAULT '',
                    PRIMARY KEY(teacher,review,issue,entry));
            """)
            self._migrate(db)
        self._seed_missing_disciplines()

    def _migrate(self, db):
        wcols = {r['name'] for r in db.execute('PRAGMA table_info(works)').fetchall()}
        if 'discipline' not in wcols:
            db.execute("ALTER TABLE works ADD COLUMN discipline TEXT NOT NULL DEFAULT '教育学与教学研究'")
        if 'version' not in wcols:
            db.execute("ALTER TABLE works ADD COLUMN version TEXT NOT NULL DEFAULT ''")
        if 'created_at' not in wcols:
            db.execute("ALTER TABLE works ADD COLUMN created_at TEXT NOT NULL DEFAULT ''")
        ecols = {r['name'] for r in db.execute('PRAGMA table_info(entries)').fetchall()}
        if 'created_at' not in ecols:
            db.execute("ALTER TABLE entries ADD COLUMN created_at TEXT NOT NULL DEFAULT ''")
        if 'tags' not in ecols:
            db.execute("ALTER TABLE entries ADD COLUMN tags TEXT NOT NULL DEFAULT ''")
        fcols = {r['name'] for r in db.execute('PRAGMA table_info(feedback)').fetchall()}
        if 'updated_at' not in fcols:
            db.execute("ALTER TABLE feedback ADD COLUMN updated_at TEXT NOT NULL DEFAULT ''")
        if 'reason' not in fcols:
            db.execute("ALTER TABLE feedback ADD COLUMN reason TEXT NOT NULL DEFAULT ''")

    def _seed_missing_disciplines(self):
        """按学科初始化种子资料：若某个预置学科在库中尚无资料，则补齐该学科首批参考资料。"""
        with self.db() as db:
            existing_disciplines = {r[0] for r in db.execute('SELECT DISTINCT discipline FROM works').fetchall()}
        for item in SEED_RECORDS:
            if item['discipline'] in existing_disciplines:
                continue
            tid = self.ensure_teacher(item['contributor'])
            self.contribute(tid, {
                'consent': True,
                'discipline': item['discipline'],
                'kind': item['kind'],
                'title': item['title'],
                'author': item['author'],
                'year': item['year'],
                'venue': item['venue'],
                'version': item['version'],
                'url': item['url'],
                'doi': item['doi'],
                'locator': item['locator'],
                'passage': item['passage'],
                'note': item['note'],
                'tags': item.get('tags', ''),
            })

    @contextmanager
    def db(self):
        db = sqlite3.connect(self.path, timeout=10)
        db.row_factory = sqlite3.Row
        db.execute('PRAGMA foreign_keys=ON')
        try:
            with db:
                yield db
        finally:
            db.close()

    def ensure_teacher(self, name):
        name = field({'name': name or '本机评阅教师'}, 'name', 50, True)
        with self.db() as db:
            row = db.execute('SELECT id FROM teachers WHERE name=?', (name,)).fetchone()
            if row:
                return row['id']
            return db.execute('INSERT INTO teachers(name,credential) VALUES(?,NULL)', (name,)).lastrowid

    def new_teacher(self, name):
        name = field({'name': name}, 'name', 50, True)
        code = secrets.token_urlsafe(20)
        with self.db() as db:
            try:
                db.execute('INSERT INTO teachers(name,credential) VALUES(?,?)', (name, digest(code)))
            except sqlite3.IntegrityError as exc:
                raise InputError('该教师名称已存在，请使用一个未占用的名称。') from exc
        return code

    def login(self, code):
        with self.db() as db:
            user = db.execute('SELECT id,name FROM teachers WHERE credential=?', (digest(code),)).fetchone()
            if not user:
                return None
            token = secrets.token_urlsafe(32)
            db.execute('DELETE FROM sessions WHERE expires<=?', (int(time.time()),))
            db.execute('INSERT INTO sessions VALUES(?,?,?)', (digest(token), user['id'], int(time.time()) + 86400))
            return dict(token=token, **dict(user))

    def identity(self, token):
        if not token or len(token) > 128:
            return None
        with self.db() as db:
            user = db.execute(
                'SELECT t.id,t.name FROM sessions s JOIN teachers t ON t.id=s.teacher WHERE s.token=? AND s.expires>?',
                (digest(token), int(time.time()))
            ).fetchone()
            return dict(user) if user else None

    def logout(self, token):
        with self.db() as db:
            db.execute('DELETE FROM sessions WHERE token=?', (digest(token),))

    def disciplines(self):
        with self.db() as db:
            rows = [r[0] for r in db.execute('SELECT DISTINCT discipline FROM works ORDER BY discipline').fetchall() if r[0]]
        for d in (DEFAULT_DISCIPLINE, 'AI 与社会学'):
            if d not in rows:
                rows.append(d)
        return rows

    def contribute(self, teacher, data):
        if data.get('consent') is not True:
            raise InputError('请确认该资料已获准在本学科参考库中共享使用。')
        title = field(data, 'title', 400, True)
        author = field(data, 'author', 250)
        year = field(data, 'year', 16)
        venue = field(data, 'venue', 400)
        version = field(data, 'version', 120)
        discipline = field(data, 'discipline', 80) or DEFAULT_DISCIPLINE
        url = field(data, 'url', 2000)
        if url and (urlsplit(url).scheme not in ('https', 'http') or not urlsplit(url).hostname):
            raise InputError('来源链接须为完整的 http 或 https 地址。')
        doi = re.sub(r'^(?:https?://(?:dx\.)?doi\.org/|doi:\s*)', '', field(data, 'doi', 300).lower()).strip()
        if not doi and re.match(r'https?://(?:dx\.)?doi\.org/', url, re.I):
            doi = urlsplit(url).path[1:].lower()
        if doi and not re.fullmatch(r'10\.\d{4,9}/[^\s]+', doi):
            raise InputError('请核对 DOI，或留空。')
        raw_kind = data.get('kind', '同行研究示例')
        kind = KIND_ALIAS.get(raw_kind)
        if kind not in VALID_KINDS:
            raise InputError('请选择资料类型（评阅要求 或 同行研究示例）。')
        passage = field(data, 'passage', 6000)
        locator = field(data, 'locator', 250)
        note = field(data, 'note', 1200)
        tags = clean_tags(field(data, 'tags', 300))
        fulltext = field(data, 'fulltext', 600000)
        if passage and not locator:
            raise InputError('提供可核对原段时，请注明所在页码或章节位置。')
        if passage and not (doi or url or venue or author):
            raise InputError('请补充出处、链接、DOI 或作者信息，以便核对选段来源。')
        if fulltext and (data.get('fullConsent') is not True):
            raise InputError('如附带导入全文，请勾选确认有权共享全文。')
        identity = digest('\n'.join(normalize(val) for val in (title, author, year)))
        signature = digest('\n'.join([kind, passage, locator, note, tags, digest(fulltext)]))
        now = time.strftime('%Y-%m-%d %H:%M:%S')
        with self.db() as db:
            db.execute('BEGIN IMMEDIATE')
            row = db.execute(
                "SELECT * FROM works WHERE (doi=? AND doi!='') OR identity=? ORDER BY (doi=? AND doi!='') DESC LIMIT 1",
                (doi, identity, doi)
            ).fetchone()
            if row and doi and row['doi'] and doi != row['doi']:
                identity = digest(identity + '\n' + doi)
                row = db.execute('SELECT * FROM works WHERE identity=?', (identity,)).fetchone()
            merged = bool(row)
            if not row:
                work = db.execute(
                    'INSERT INTO works(title,author,year,venue,url,doi,identity,discipline,version,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)',
                    (title, author, year, venue, url, doi, identity, discipline, version, now)
                ).lastrowid
            else:
                work = row['id']
                if doi and not row['doi']:
                    db.execute('UPDATE works SET doi=? WHERE id=?', (doi, work))
                if url and not row['url']:
                    db.execute('UPDATE works SET url=? WHERE id=?', (url, work))
                if venue and not row['venue']:
                    db.execute('UPDATE works SET venue=? WHERE id=?', (venue, work))
                if version and not row['version']:
                    db.execute('UPDATE works SET version=? WHERE id=?', (version, work))
            db.execute(
                'INSERT OR IGNORE INTO entries(work,owner,kind,passage,locator,note,fulltext,signature,tags,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)',
                (work, teacher, kind, passage, locator, note, fulltext, signature, tags, now)
            )
            entry_id = db.execute(
                'SELECT id FROM entries WHERE work=? AND owner=? AND signature=?',
                (work, teacher, signature)
            ).fetchone()[0]
            return {'entryId': entry_id, 'workId': work, 'merged': merged}

    def update_entry(self, entry_id, data):
        """编辑已有参考库条目的题录、原段、评注或标签。"""
        if type(entry_id) is not int or entry_id <= 0:
            raise InputError('条目编号无效。')
        title = field(data, 'title', 400, True)
        author = field(data, 'author', 250)
        year = field(data, 'year', 16)
        venue = field(data, 'venue', 400)
        version = field(data, 'version', 120)
        discipline = field(data, 'discipline', 80) or DEFAULT_DISCIPLINE
        url = field(data, 'url', 2000)
        if url and (urlsplit(url).scheme not in ('https', 'http') or not urlsplit(url).hostname):
            raise InputError('来源链接须为完整的 http 或 https 地址。')
        doi = re.sub(r'^(?:https?://(?:dx\.)?doi\.org/|doi:\s*)', '', field(data, 'doi', 300).lower()).strip()
        if doi and not re.fullmatch(r'10\.\d{4,9}/[^\s]+', doi):
            raise InputError('请核对 DOI，或留空。')
        kind = KIND_ALIAS.get(data.get('kind', '同行研究示例'))
        if kind not in VALID_KINDS:
            raise InputError('请选择资料类型（评阅要求 或 同行研究示例）。')
        passage = field(data, 'passage', 6000)
        locator = field(data, 'locator', 250)
        note = field(data, 'note', 1200)
        tags = clean_tags(field(data, 'tags', 300))
        if passage and not locator:
            raise InputError('提供可核对原段时，请注明所在页码或章节位置。')
        with self.db() as db:
            db.execute('BEGIN IMMEDIATE')
            row = db.execute('SELECT id, work, owner, fulltext FROM entries WHERE id=?', (entry_id,)).fetchone()
            if not row:
                raise InputError('未找到该参考库条目。')
            sig = digest('\n'.join([kind, passage, locator, note, tags, digest(row['fulltext'])]))
            try:
                db.execute(
                    'UPDATE works SET title=?, author=?, year=?, venue=?, version=?, url=?, doi=?, discipline=? WHERE id=?',
                    (title, author, year, venue, version, url, doi, discipline, row['work'])
                )
            except sqlite3.IntegrityError as exc:
                raise InputError('更新后的 DOI 与库中另一篇文献重复，请检查。') from exc
            db.execute(
                'UPDATE entries SET kind=?, passage=?, locator=?, note=?, tags=?, signature=? WHERE id=?',
                (kind, passage, locator, note, tags, sig, entry_id)
            )
        return {'ok': True, 'entryId': entry_id}

    def delete_entry(self, entry_id):
        """删除单条教师评注/选段；若对应论文已无任何条目，则一并清理。"""
        if type(entry_id) is not int or entry_id <= 0:
            raise InputError('条目编号无效。')
        with self.db() as db:
            db.execute('BEGIN IMMEDIATE')
            row = db.execute('SELECT work FROM entries WHERE id=?', (entry_id,)).fetchone()
            if not row:
                raise InputError('未找到该参考库条目。')
            db.execute('DELETE FROM feedback WHERE entry=?', (entry_id,))
            db.execute('DELETE FROM entries WHERE id=?', (entry_id,))
            rem = db.execute('SELECT COUNT(*) FROM entries WHERE work=?', (row['work'],)).fetchone()[0]
            if rem == 0:
                db.execute('DELETE FROM works WHERE id=?', (row['work'],))
        return {'ok': True}

    def entries(self, discipline=None):
        sql = """SELECT e.id, w.id AS work, w.discipline, w.title, w.author, w.year, w.venue, w.version, w.url, w.doi,
            t.name AS contributor, e.kind, e.passage, e.locator, e.note, e.tags, e.created_at AS createdAt,
            (length(e.fulltext)>0) AS hasFulltext
            FROM entries e JOIN works w ON w.id=e.work JOIN teachers t ON t.id=e.owner"""
        params = ()
        if discipline and discipline != 'all':
            sql += ' WHERE w.discipline=?'
            params = (discipline,)
        sql += ' ORDER BY e.id DESC'
        with self.db() as db:
            rows = db.execute(sql, params).fetchall()
            fb_rows = db.execute(
                'SELECT entry, verdict, reason FROM feedback ORDER BY updated_at DESC'
            ).fetchall()
        fb_map = {}
        caution_map = {}
        for r in fb_rows:
            eid = r['entry']
            fb_map.setdefault(eid, Counter())[r['verdict']] += 1
            if r['verdict'] == '不适用于此处' and r['reason']:
                arr = caution_map.setdefault(eid, [])
                if r['reason'] not in arr and len(arr) < 4:
                    arr.append(r['reason'])
        result = []
        for r in rows:
            d = dict(r)
            d['kind'] = KIND_ALIAS.get(d['kind'], d['kind'])
            d['tagList'] = [x for x in (d.get('tags') or '').split(',') if x]
            counts = fb_map.get(d['id'], {})
            d['feedbackStats'] = {
                'appropriate': counts.get('引用恰当', 0),
                'inappropriate': counts.get('不适用于此处', 0),
            }
            d['cautionNotes'] = caution_map.get(d['id'], [])
            result.append(d)
        return result

    def works_grouped(self, discipline=None):
        """按论文/资料聚合条目：同一篇论文被多位老师推荐时保留各自的评注与选段。"""
        all_entries = self.entries(discipline)
        grouped = {}
        order = []
        for e in all_entries:
            wid = e['work']
            if wid not in grouped:
                order.append(wid)
                grouped[wid] = {
                    'workId': wid,
                    'discipline': e['discipline'],
                    'title': e['title'],
                    'author': e['author'],
                    'year': e['year'],
                    'venue': e['venue'],
                    'version': e['version'],
                    'url': e['url'],
                    'doi': e['doi'],
                    'kind': e['kind'],
                    'hasPassage': False,
                    'demo': is_demo_work(e),
                    'appropriateCount': 0,
                    'inappropriateCount': 0,
                    'tagList': [],
                    'entries': [],
                }
            w = grouped[wid]
            if e['passage']:
                w['hasPassage'] = True
            if e['kind'] == '评阅要求':
                w['kind'] = '评阅要求'
            w['appropriateCount'] += e['feedbackStats']['appropriate']
            w['inappropriateCount'] += e['feedbackStats']['inappropriate']
            for tg in e['tagList']:
                if tg not in w['tagList']:
                    w['tagList'].append(tg)
            w['entries'].append({
                'id': e['id'],
                'contributor': e['contributor'],
                'kind': e['kind'],
                'locator': e['locator'],
                'passage': e['passage'],
                'note': e['note'],
                'tags': e['tags'],
                'tagList': e['tagList'],
                'createdAt': e['createdAt'],
                'hasFulltext': bool(e['hasFulltext']),
                'feedbackStats': e['feedbackStats'],
                'cautionNotes': e['cautionNotes'],
            })
        return [grouped[wid] for wid in order]

    def fulltext(self, entry):
        with self.db() as db:
            row = db.execute('SELECT fulltext FROM entries WHERE id=?', (entry,)).fetchone()
            return row[0] if row else None

    def retrieve(self, paper, criteria, discipline=None):
        return self.retrieve_for_review(paper, criteria, discipline)['verifiable']

    def retrieve_for_review(self, paper, criteria, discipline=None, include_demo=False):
        """为批改检索参考库：
        - verifiable：含可核对原段的材料（带标签加权 + 过往误用提醒）
        - bibOnly：仅含题录的论文（仅可用于推荐阅读，不可用于支撑具体批评）
        """
        raw_query = (paper or '') + ' ' + (criteria or '')
        norm_query = normalize(raw_query)
        query = terms(raw_query)
        all_rows = self.entries(discipline)
        if not include_demo:
            all_rows = [r for r in all_rows if not is_demo_work(r)]

        verifiable_candidates = []
        frequencies = Counter()
        for row in all_rows:
            if not row['passage']:
                continue
            features = terms(' '.join(row[k] for k in ('title', 'passage', 'note', 'locator', 'venue', 'tags')))
            frequencies.update(features)
            verifiable_candidates.append((row, features))

        scored_verifiable = []
        for row, features in verifiable_candidates:
            if not features:
                continue
            common = query & features
            # 标签精准命中加权（缓解中英文与同义词漏检）
            tag_hits = sum(1 for tg in row['tagList'] if normalize(tg) in norm_query)
            if len(common) < 1 and tag_hits == 0 and row['kind'] != '评阅要求':
                continue
            score = sum(1 + math.log((1 + len(verifiable_candidates)) / (1 + frequencies[t])) for t in common) / math.sqrt(len(features))
            score += 0.9 * tag_hits
            if row['kind'] == '评阅要求':
                score += 0.5
            fb = row.get('feedbackStats') or {}
            score += 0.15 * fb.get('appropriate', 0) - 0.25 * fb.get('inappropriate', 0)
            scored_verifiable.append((score, row))

        verifiable = [row for _, row in sorted(scored_verifiable, key=lambda pair: -pair[0])[:6]]

        works_with_passage = {r['work'] for r in all_rows if r['passage']}
        bib_works = {}
        for row in all_rows:
            wid = row['work']
            if wid in works_with_passage or wid in bib_works:
                continue
            features = terms(' '.join(row[k] for k in ('title', 'note', 'venue', 'author', 'tags')))
            common = query & features
            tag_hits = sum(1 for tg in row['tagList'] if normalize(tg) in norm_query)
            score = (len(common) / math.sqrt(max(1, len(features))) if features else 0.0) + 0.8 * tag_hits
            bib_works[wid] = (score, {
                'workId': wid,
                'entryId': row['id'],
                'discipline': row['discipline'],
                'title': row['title'],
                'author': row['author'],
                'year': row['year'],
                'venue': row['venue'],
                'version': row['version'],
                'url': row['url'],
                'doi': row['doi'],
                'kind': row['kind'],
                'note': row['note'],
                'tags': row['tags'],
                'contributor': row['contributor'],
            })
        bib_only = [item for _, item in sorted(bib_works.values(), key=lambda pair: -pair[0])[:3]]
        return {'verifiable': verifiable, 'bibOnly': bib_only}

    def feedback(self, teacher, data):
        review = field(data, 'review', 120, True)
        issue = field(data, 'issue', 100, True)
        verdict = data.get('verdict')
        entry = data.get('entry')
        reason = field(data, 'reason', 200)
        if verdict not in ('引用恰当', '不适用于此处', '待核对') or type(entry) is not int:
            raise InputError('反馈内容有误。')
        if verdict != '不适用于此处':
            reason = ''
        now = time.strftime('%Y-%m-%d %H:%M:%S')
        with self.db() as db:
            if not db.execute("SELECT 1 FROM entries WHERE id=? AND passage!=''", (entry,)).fetchone():
                raise InputError('未找到该文献选段。')
            db.execute(
                """INSERT INTO feedback(teacher,review,issue,entry,verdict,reason,updated_at) VALUES(?,?,?,?,?,?,?)
                   ON CONFLICT(teacher,review,issue,entry)
                   DO UPDATE SET verdict=excluded.verdict, reason=excluded.reason, updated_at=excluded.updated_at""",
                (teacher, review, issue, entry, verdict, reason, now)
            )
        return self.entry_feedback_stats(entry)

    def entry_feedback_stats(self, entry):
        with self.db() as db:
            rows = db.execute(
                'SELECT verdict, COUNT(*) AS cnt FROM feedback WHERE entry=? GROUP BY verdict',
                (entry,)
            ).fetchall()
        counts = {r['verdict']: r['cnt'] for r in rows}
        return {
            'appropriate': counts.get('引用恰当', 0),
            'inappropriate': counts.get('不适用于此处', 0),
        }

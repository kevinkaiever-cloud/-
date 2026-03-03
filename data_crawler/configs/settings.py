"""
全局配置文件 - 高考数据 & 招聘数据爬虫
"""
import os
from dotenv import load_dotenv

load_dotenv()

# ============ 基础配置 ============
PROJECT_NAME = "data_crawler"
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(BASE_DIR, "data")

# ============ 请求配置 ============
REQUEST_TIMEOUT = 30
RETRY_TIMES = 3
RETRY_DELAY = 2
DOWNLOAD_DELAY = 1.5
CONCURRENT_REQUESTS = 4

# ============ 代理配置 ============
PROXY_ENABLED = False
PROXY_POOL_URL = os.getenv("PROXY_POOL_URL", "")
PROXY_LIST = []

# ============ 数据年份范围 ============
YEAR_START = 2015
YEAR_END = 2025
YEARS = list(range(YEAR_START, YEAR_END + 1))

# ============ 省份列表 ============
PROVINCES = [
    "北京", "天津", "河北", "山西", "内蒙古",
    "辽宁", "吉林", "黑龙江", "上海", "江苏",
    "浙江", "安徽", "福建", "江西", "山东",
    "河南", "湖北", "湖南", "广东", "广西",
    "海南", "重庆", "四川", "贵州", "云南",
    "西藏", "陕西", "甘肃", "青海", "宁夏", "新疆",
]

PROVINCE_CODES = {
    "北京": "11", "天津": "12", "河北": "13", "山西": "14", "内蒙古": "15",
    "辽宁": "21", "吉林": "22", "黑龙江": "23", "上海": "31", "江苏": "32",
    "浙江": "33", "安徽": "34", "福建": "35", "江西": "36", "山东": "37",
    "河南": "41", "湖北": "42", "湖南": "43", "广东": "44", "广西": "45",
    "海南": "46", "重庆": "50", "四川": "51", "贵州": "52", "云南": "53",
    "西藏": "54", "陕西": "61", "甘肃": "62", "青海": "63", "宁夏": "64",
    "新疆": "65",
}

# ============ 科类 ============
SUBJECT_TYPES = {
    "理科": "1",
    "文科": "2",
    "综合改革": "3",
}

BATCH_TYPES = {
    "本科一批": "1",
    "本科二批": "2",
    "专科批": "3",
    "本科批": "7",
}

# ============ 高考数据源配置 ============
GAOKAO_SOURCES = {
    "eol": {
        "name": "中国教育在线",
        "base_url": "https://gkcx.eol.cn",
        "api_url": "https://api.eol.cn",
        "enabled": True,
    },
    "gaokao_chsi": {
        "name": "阳光高考",
        "base_url": "https://gaokao.chsi.com.cn",
        "enabled": True,
    },
    "zhiyuan": {
        "name": "掌上高考",
        "base_url": "https://www.gaokao.cn",
        "api_url": "https://api.zjzw.cn",
        "enabled": True,
    },
}

# ============ 招聘数据源配置 ============
JOB_SOURCES = {
    "zhipin": {
        "name": "BOSS直聘",
        "base_url": "https://www.zhipin.com",
        "enabled": True,
    },
    "lagou": {
        "name": "拉勾网",
        "base_url": "https://www.lagou.com",
        "enabled": True,
    },
    "liepin": {
        "name": "猎聘",
        "base_url": "https://www.liepin.com",
        "enabled": True,
    },
    "51job": {
        "name": "前程无忧",
        "base_url": "https://www.51job.com",
        "enabled": True,
    },
}

# ============ User-Agent 池 ============
USER_AGENTS = [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15",
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0",
]

# ============ 请求头模板 ============
DEFAULT_HEADERS = {
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
    "Accept-Encoding": "gzip, deflate, br",
    "Connection": "keep-alive",
    "Upgrade-Insecure-Requests": "1",
    "Cache-Control": "max-age=0",
}

# ============ Scrapy 设置 ============
SCRAPY_SETTINGS = {
    "BOT_NAME": PROJECT_NAME,
    "ROBOTSTXT_OBEY": False,
    "CONCURRENT_REQUESTS": CONCURRENT_REQUESTS,
    "DOWNLOAD_DELAY": DOWNLOAD_DELAY,
    "COOKIES_ENABLED": True,
    "TELNETCONSOLE_ENABLED": False,
    "DEFAULT_REQUEST_HEADERS": DEFAULT_HEADERS,
    "RETRY_TIMES": RETRY_TIMES,
    "RETRY_HTTP_CODES": [500, 502, 503, 504, 408, 429],
    "LOG_LEVEL": "INFO",
    "DOWNLOAD_HANDLERS": {
        "http": "scrapy_playwright.handler.ScrapyPlaywrightDownloadHandler",
        "https": "scrapy_playwright.handler.ScrapyPlaywrightDownloadHandler",
    },
    "TWISTED_REACTOR": "twisted.internet.asyncioreactor.AsyncioSelectorReactor",
    "PLAYWRIGHT_BROWSER_TYPE": "chromium",
    "PLAYWRIGHT_LAUNCH_OPTIONS": {
        "headless": True,
        "args": [
            "--no-sandbox",
            "--disable-blink-features=AutomationControlled",
            "--disable-dev-shm-usage",
        ],
    },
}

# ============ 热门企业列表 ============
HOT_COMPANIES = [
    "华为", "腾讯", "阿里巴巴", "字节跳动", "百度",
    "京东", "美团", "小米", "网易", "拼多多",
    "比亚迪", "宁德时代", "中兴通讯", "大疆", "蚂蚁集团",
    "快手", "滴滴", "携程", "微软中国", "苹果中国",
    "三一重工", "海尔", "格力", "中国银行", "工商银行",
    "建设银行", "中国平安", "中国移动", "中国联通", "中国电信",
    "国家电网", "中石油", "中石化", "中国中车", "中国航天科技",
]

# ============ 热门职位类型 ============
HOT_JOB_TYPES = [
    "软件开发", "前端开发", "后端开发", "算法工程师", "数据分析",
    "产品经理", "人工智能", "机器学习", "运维工程师", "测试工程师",
    "市场营销", "财务会计", "人力资源", "销售", "机械工程师",
    "电气工程师", "土木工程师", "化工工程师", "项目管理", "管理培训生",
]

# ============ 输出配置 ============
OUTPUT_FORMAT = "both"  # csv, excel, both
CSV_ENCODING = "utf-8-sig"
EXCEL_ENGINE = "openpyxl"

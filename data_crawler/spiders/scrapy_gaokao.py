"""
基于 Scrapy + Playwright 的高考数据爬虫
适用于需要浏览器渲染的复杂页面

用法 (通过 scrapy 命令行):
    cd data_crawler
    scrapy runspider spiders/scrapy_gaokao.py -o data/gaokao/scrapy_output.json

也可通过 scripts/run_scrapy.py 运行
"""
import scrapy
from scrapy import Request
from scrapy.http import TextResponse
from loguru import logger
import json
import re


class GaokaoScrapySpider(scrapy.Spider):
    """Scrapy版高考数据爬虫（支持Playwright渲染）"""

    name = "gaokao_scrapy"
    allowed_domains = ["eol.cn", "gaokao.cn", "zjzw.cn"]

    custom_settings = {
        "CONCURRENT_REQUESTS": 2,
        "DOWNLOAD_DELAY": 2,
        "COOKIES_ENABLED": True,
        "ROBOTSTXT_OBEY": False,
        "DOWNLOAD_HANDLERS": {
            "http": "scrapy_playwright.handler.ScrapyPlaywrightDownloadHandler",
            "https": "scrapy_playwright.handler.ScrapyPlaywrightDownloadHandler",
        },
        "TWISTED_REACTOR": "twisted.internet.asyncioreactor.AsyncioSelectorReactor",
        "PLAYWRIGHT_BROWSER_TYPE": "chromium",
        "PLAYWRIGHT_LAUNCH_OPTIONS": {
            "headless": True,
            "args": ["--no-sandbox", "--disable-blink-features=AutomationControlled"],
        },
        "USER_AGENT": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "FEEDS": {
            "data/gaokao/scrapy_results.json": {
                "format": "json",
                "encoding": "utf-8",
                "indent": 2,
            },
        },
    }

    EOL_API = "https://api.eol.cn/gkcx/api"

    def start_requests(self):
        """生成初始请求"""
        # 院校列表（API接口，不需要Playwright）
        for page in range(1, 21):
            url = f"{self.EOL_API}/school/hotlists?page={page}&size=50&sort=view_total&order=desc"
            yield Request(
                url,
                callback=self.parse_school_list,
                meta={"page": page},
                headers={
                    "Referer": "https://gkcx.eol.cn/",
                    "Origin": "https://gkcx.eol.cn",
                },
            )

        # 院校排名
        for rtype in ["soft", "qs"]:
            url = f"{self.EOL_API}/school/ranklist?page=1&size=200&type={rtype}"
            yield Request(
                url,
                callback=self.parse_rankings,
                meta={"ranking_type": rtype},
                headers={
                    "Referer": "https://gkcx.eol.cn/",
                    "Origin": "https://gkcx.eol.cn",
                },
            )

    def parse_school_list(self, response: TextResponse):
        try:
            data = json.loads(response.text)
        except json.JSONDecodeError:
            logger.error(f"JSON解析失败: {response.url}")
            return

        if data.get("code") != "0":
            return

        items = data.get("data", {}).get("item", [])
        for item in items:
            school_id = item.get("school_id", "")
            school = {
                "type": "school_info",
                "school_id": school_id,
                "name": item.get("name", "").strip(),
                "province": item.get("province_name", "").strip(),
                "city": item.get("city_name", "").strip(),
                "school_type": item.get("type_name", "").strip(),
                "level": item.get("level_name", "").strip(),
                "is_985": item.get("f985", 0) == 1,
                "is_211": item.get("f211", 0) == 1,
                "is_double_first_class": item.get("dual_class", 0) == 1,
                "nature": item.get("nature_name", "").strip(),
            }
            yield school

            # 为每个院校生成分数线请求
            if school_id:
                for year in range(2020, 2026):
                    score_url = (
                        f"{self.EOL_API}/school/provincescore"
                        f"?school_id={school_id}&year={year}"
                    )
                    yield Request(
                        score_url,
                        callback=self.parse_score_lines,
                        meta={
                            "school_id": school_id,
                            "school_name": school["name"],
                            "year": year,
                        },
                        headers={
                            "Referer": "https://gkcx.eol.cn/",
                            "Origin": "https://gkcx.eol.cn",
                        },
                        priority=-1,
                    )

    def parse_score_lines(self, response: TextResponse):
        try:
            data = json.loads(response.text)
        except json.JSONDecodeError:
            return

        if data.get("code") != "0":
            return

        school_name = response.meta["school_name"]
        school_id = response.meta["school_id"]

        items = data.get("data", {}).get("item", [])
        for item in items:
            yield {
                "type": "score_line",
                "school_id": school_id,
                "school_name": school_name,
                "year": item.get("year"),
                "province": item.get("province_name", "").strip(),
                "subject_type": item.get("type_name", "").strip(),
                "batch": item.get("batch_name", "").strip(),
                "min_score": self._safe_score(item.get("min")),
                "max_score": self._safe_score(item.get("max")),
                "avg_score": self._safe_score(item.get("average")),
                "min_rank": self._safe_rank(item.get("min_section")),
                "province_line": self._safe_score(item.get("proscore")),
            }

    def parse_rankings(self, response: TextResponse):
        try:
            data = json.loads(response.text)
        except json.JSONDecodeError:
            return

        if data.get("code") != "0":
            return

        ranking_type = response.meta["ranking_type"]
        items = data.get("data", {}).get("item", [])
        for item in items:
            yield {
                "type": "ranking",
                "rank": item.get("ranking"),
                "school_name": item.get("name", "").strip(),
                "school_id": item.get("school_id", ""),
                "province": item.get("province_name", "").strip(),
                "school_type": item.get("type_name", "").strip(),
                "score": item.get("score"),
                "ranking_type": ranking_type,
                "year": item.get("year"),
            }

    @staticmethod
    def _safe_score(val):
        if val is None:
            return None
        try:
            s = int(float(str(val).replace(",", "")))
            return s if 0 <= s <= 750 else None
        except (ValueError, TypeError):
            return None

    @staticmethod
    def _safe_rank(val):
        if val is None:
            return None
        try:
            return int(str(val).replace(",", "").replace("，", ""))
        except (ValueError, TypeError):
            return None

"""
BOSS直聘招聘数据爬虫 (使用 Playwright)
数据来源: https://www.zhipin.com
获取内容: 企业招聘信息、职位详情、薪资范围
"""
import asyncio
import json
import re
from typing import Optional
from loguru import logger

from .base_spider import BaseSpider
from configs.settings import HOT_COMPANIES, HOT_JOB_TYPES
from utils.helpers import clean_text, safe_int, get_timestamp
from utils.anti_detect import (
    get_stealth_js, get_playwright_context_options,
    simulate_human_behavior
)


class JobsZhipinSpider(BaseSpider):
    """
    BOSS直聘爬虫
    该站反爬非常强，使用 Playwright 模拟真实浏览器行为
    """

    name = "jobs_zhipin"
    category = "jobs"

    BASE_URL = "https://www.zhipin.com"
    SEARCH_URL = f"{BASE_URL}/web/geek/job"

    async def _init_browser(self):
        from playwright.async_api import async_playwright
        self._playwright = await async_playwright().start()
        context_opts = get_playwright_context_options()
        self._browser = await self._playwright.chromium.launch(
            headless=True,
            args=[
                "--no-sandbox",
                "--disable-blink-features=AutomationControlled",
                "--disable-dev-shm-usage",
            ]
        )
        self._context = await self._browser.new_context(**context_opts)
        self._page = await self._context.new_page()
        await self._page.evaluate(get_stealth_js())

    async def _close_browser(self):
        try:
            if hasattr(self, '_page'):
                await self._page.close()
            if hasattr(self, '_context'):
                await self._context.close()
            if hasattr(self, '_browser'):
                await self._browser.close()
            if hasattr(self, '_playwright'):
                await self._playwright.stop()
        except Exception:
            pass

    async def search_jobs(self, keyword: str, city: str = "101010100",
                          page: int = 1) -> list[dict]:
        """
        搜索职位
        city: 城市代码 (101010100=北京, 101020100=上海, 101280100=广州, 101280600=深圳)
        """
        url = f"{self.SEARCH_URL}?query={keyword}&city={city}&page={page}"

        try:
            await self._page.goto(url, wait_until="domcontentloaded", timeout=30000)
            await simulate_human_behavior(self._page)
            await self._page.wait_for_timeout(3000)

            # 检查是否触发验证
            content = await self._page.content()
            if "安全验证" in content or "verify" in content.lower():
                logger.warning(f"触发安全验证，跳过: {keyword}")
                return []

            jobs = []
            job_cards = await self._page.query_selector_all(".job-card-wrapper")

            if not job_cards:
                job_cards = await self._page.query_selector_all("[class*='job-card']")

            for card in job_cards:
                try:
                    job = await self._parse_job_card(card, keyword)
                    if job:
                        jobs.append(job)
                except Exception as e:
                    logger.debug(f"解析职位卡片失败: {e}")
                    continue

            logger.info(f"[BOSS] 搜索 '{keyword}' 第{page}页: 获取 {len(jobs)} 个职位")
            return jobs

        except Exception as e:
            logger.warning(f"[BOSS] 搜索失败 (keyword={keyword}, page={page}): {e}")
            return []

    async def _parse_job_card(self, card, keyword: str) -> Optional[dict]:
        title_el = await card.query_selector(".job-name, [class*='job-title']")
        salary_el = await card.query_selector(".salary, [class*='salary']")
        company_el = await card.query_selector(".company-name a, [class*='company-name']")
        location_el = await card.query_selector(".job-area, [class*='job-area']")
        tags_els = await card.query_selector_all(".tag-list li, .job-tags span")
        info_el = await card.query_selector(".company-tag-list, .info-desc")
        exp_el = await card.query_selector(".job-info .tag-list li:first-child")

        title = clean_text(await title_el.inner_text()) if title_el else ""
        if not title:
            return None

        salary_text = clean_text(await salary_el.inner_text()) if salary_el else ""
        salary_min, salary_max = self._parse_salary(salary_text)

        tags = []
        for tag_el in tags_els:
            tags.append(clean_text(await tag_el.inner_text()))

        return {
            "search_keyword": keyword,
            "title": title,
            "salary_text": salary_text,
            "salary_min": salary_min,
            "salary_max": salary_max,
            "company": clean_text(await company_el.inner_text()) if company_el else "",
            "location": clean_text(await location_el.inner_text()) if location_el else "",
            "tags": tags,
            "info": clean_text(await info_el.inner_text()) if info_el else "",
            "source": "boss_zhipin",
        }

    @staticmethod
    def _parse_salary(salary_text: str) -> tuple[Optional[int], Optional[int]]:
        """解析薪资文本，如 '15-25K·14薪'"""
        if not salary_text:
            return None, None
        match = re.search(r'(\d+)-(\d+)[Kk]', salary_text)
        if match:
            return int(match.group(1)) * 1000, int(match.group(2)) * 1000
        match = re.search(r'(\d+)-(\d+)元', salary_text)
        if match:
            return int(match.group(1)), int(match.group(2))
        return None, None

    async def crawl_company_jobs(self, company: str, cities: list[str] = None,
                                  max_pages: int = 3) -> list[dict]:
        """爬取某企业的招聘信息"""
        if cities is None:
            cities = ["101010100", "101020100", "101280100", "101280600"]

        all_jobs = []
        for city in cities:
            for page in range(1, max_pages + 1):
                jobs = await self.search_jobs(company, city, page)
                all_jobs.extend(jobs)
                if not jobs or len(jobs) < 10:
                    break
                await asyncio.sleep(5 + page * 2)  # 长延迟避免封禁

        return all_jobs

    async def crawl_job_type(self, job_type: str, cities: list[str] = None,
                              max_pages: int = 3) -> list[dict]:
        """爬取某类职位的招聘信息"""
        if cities is None:
            cities = ["101010100"]

        all_jobs = []
        for city in cities:
            for page in range(1, max_pages + 1):
                jobs = await self.search_jobs(job_type, city, page)
                all_jobs.extend(jobs)
                if not jobs or len(jobs) < 10:
                    break
                await asyncio.sleep(5 + page * 2)

        return all_jobs

    async def _run_async(self, task: str = "companies",
                          companies: list[str] = None,
                          job_types: list[str] = None,
                          max_pages: int = 3, **kwargs):
        await self._init_browser()
        try:
            if task in ("companies", "all"):
                target_companies = companies or HOT_COMPANIES[:10]
                logger.info(f"=== [BOSS] 爬取 {len(target_companies)} 家企业招聘 ===")
                for company in target_companies:
                    logger.info(f"正在爬取: {company}")
                    jobs = await self.crawl_company_jobs(company, max_pages=max_pages)
                    for job in jobs:
                        self.add_result({"type": "company_job", **job})
                    await asyncio.sleep(10)  # 企业间长间隔
                self.save_results("zhipin_company_jobs.json")

            if task in ("job_types", "all"):
                target_types = job_types or HOT_JOB_TYPES[:10]
                logger.info(f"=== [BOSS] 爬取 {len(target_types)} 类职位 ===")
                for jt in target_types:
                    logger.info(f"正在爬取职位类型: {jt}")
                    jobs = await self.crawl_job_type(jt, max_pages=max_pages)
                    for job in jobs:
                        self.add_result({"type": "job_type_search", **job})
                    await asyncio.sleep(10)
                self.save_results("zhipin_job_types.json")

        finally:
            await self._close_browser()

        return self.get_stats()

    def run(self, **kwargs):
        return asyncio.run(self._run_async(**kwargs))

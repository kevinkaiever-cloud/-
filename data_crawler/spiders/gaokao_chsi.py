"""
阳光高考网数据爬虫 (使用 Playwright 处理动态渲染)
数据来源: https://gaokao.chsi.com.cn
获取内容: 院校信息、专业介绍、招生章程
"""
import asyncio
import json
import re
from typing import Optional
from loguru import logger

from .base_spider import BaseSpider
from configs.settings import YEARS, PROVINCES
from utils.helpers import clean_text, safe_int, get_timestamp
from utils.anti_detect import (
    get_stealth_js, get_playwright_context_options,
    simulate_human_behavior
)


class GaokaoChsiSpider(BaseSpider):
    """
    阳光高考网爬虫
    该站有较强反爬机制，使用 Playwright 模拟浏览器行为
    """

    name = "gaokao_chsi"
    category = "gaokao"

    BASE_URL = "https://gaokao.chsi.com.cn"
    SCHOOL_SEARCH_URL = f"{BASE_URL}/sch/search--ss-on,option-qg,searchType-1.dhtml"
    SCHOOL_DETAIL_URL = f"{BASE_URL}/sch/schoolInfo--schId-{{school_id}}.dhtml"
    SPECIAL_URL = f"{BASE_URL}/zyk/zykList--schoolId-{{school_id}}.dhtml"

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
        except Exception as e:
            logger.debug(f"关闭浏览器时出错: {e}")

    async def _safe_goto(self, url: str, wait_until: str = "domcontentloaded",
                          timeout: int = 30000) -> bool:
        try:
            await self._page.goto(url, wait_until=wait_until, timeout=timeout)
            await simulate_human_behavior(self._page)
            return True
        except Exception as e:
            logger.warning(f"页面加载失败: {url}, 错误: {e}")
            return False

    async def crawl_school_list(self, max_pages: int = 50) -> list[dict]:
        """爬取院校列表"""
        schools = []
        for page_num in range(1, max_pages + 1):
            url = f"{self.SCHOOL_SEARCH_URL},start-{(page_num - 1) * 20}.dhtml"
            if not await self._safe_goto(url):
                break

            try:
                await self._page.wait_for_selector(".sch-list", timeout=10000)
                items = await self._page.query_selector_all(".sch-list .sch-item")

                if not items:
                    logger.info(f"第{page_num}页没有数据，停止")
                    break

                for item in items:
                    try:
                        name_el = await item.query_selector(".sch-name a")
                        name = await name_el.inner_text() if name_el else ""
                        href = await name_el.get_attribute("href") if name_el else ""
                        school_id = ""
                        if href:
                            match = re.search(r'schId-(\d+)', href)
                            if match:
                                school_id = match.group(1)

                        tags_els = await item.query_selector_all(".sch-tag span")
                        tags = []
                        for tag_el in tags_els:
                            tag_text = await tag_el.inner_text()
                            tags.append(clean_text(tag_text))

                        info_el = await item.query_selector(".sch-info")
                        info_text = await info_el.inner_text() if info_el else ""

                        school = {
                            "school_id": school_id,
                            "name": clean_text(name),
                            "tags": tags,
                            "info": clean_text(info_text),
                            "source": "chsi",
                        }
                        schools.append(school)
                    except Exception as e:
                        logger.debug(f"解析院校项失败: {e}")
                        continue

                logger.info(f"第{page_num}页: 获取到 {len(items)} 所院校, 总计 {len(schools)}")
                await asyncio.sleep(2 + (page_num % 3))  # 礼貌延迟

            except Exception as e:
                logger.warning(f"解析第{page_num}页失败: {e}")
                await asyncio.sleep(5)

        return schools

    async def crawl_school_detail(self, school_id: str) -> Optional[dict]:
        """爬取院校详细信息"""
        url = self.SCHOOL_DETAIL_URL.format(school_id=school_id)
        if not await self._safe_goto(url):
            return None

        try:
            await self._page.wait_for_selector(".school-info", timeout=10000)

            detail = {
                "school_id": school_id,
                "source": "chsi",
            }

            name_el = await self._page.query_selector("h1.school-name")
            if name_el:
                detail["name"] = clean_text(await name_el.inner_text())

            info_items = await self._page.query_selector_all(".school-info .info-item")
            for item in info_items:
                label_el = await item.query_selector(".info-label")
                value_el = await item.query_selector(".info-value")
                if label_el and value_el:
                    label = clean_text(await label_el.inner_text())
                    value = clean_text(await value_el.inner_text())
                    if "院校隶属" in label:
                        detail["belong"] = value
                    elif "所在地" in label:
                        detail["location"] = value
                    elif "院校类型" in label:
                        detail["type"] = value
                    elif "学历层次" in label:
                        detail["level"] = value

            intro_el = await self._page.query_selector(".school-intro")
            if intro_el:
                detail["introduction"] = clean_text(await intro_el.inner_text())[:500]

            return detail

        except Exception as e:
            logger.warning(f"爬取院校详情失败 (id={school_id}): {e}")
            return None

    async def crawl_specials(self, school_id: str) -> list[dict]:
        """爬取院校专业列表"""
        url = self.SPECIAL_URL.format(school_id=school_id)
        if not await self._safe_goto(url):
            return []

        specials = []
        try:
            await self._page.wait_for_selector(".zyk-list", timeout=10000)
            items = await self._page.query_selector_all(".zyk-list .zyk-item")

            for item in items:
                try:
                    name_el = await item.query_selector(".zyk-name")
                    code_el = await item.query_selector(".zyk-code")
                    level_el = await item.query_selector(".zyk-level")

                    special = {
                        "school_id": school_id,
                        "name": clean_text(await name_el.inner_text()) if name_el else "",
                        "code": clean_text(await code_el.inner_text()) if code_el else "",
                        "level": clean_text(await level_el.inner_text()) if level_el else "",
                        "source": "chsi",
                    }
                    specials.append(special)
                except Exception:
                    continue

        except Exception as e:
            logger.warning(f"爬取专业列表失败 (school_id={school_id}): {e}")

        return specials

    async def _run_async(self, task: str = "all", max_schools: int = 50, **kwargs):
        await self._init_browser()
        try:
            if task in ("schools", "all"):
                logger.info("=== [CHSI] 爬取院校列表 ===")
                schools = await self.crawl_school_list(max_pages=max_schools // 20 + 1)
                for s in schools:
                    self.add_result({"type": "school_info", **s})
                self.save_results("chsi_schools.json")

            if task in ("details", "all"):
                logger.info("=== [CHSI] 爬取院校详情 ===")
                schools = await self.crawl_school_list(max_pages=3)
                for school in schools[:max_schools]:
                    if school.get("school_id"):
                        detail = await self.crawl_school_detail(school["school_id"])
                        if detail:
                            self.add_result({"type": "school_detail", **detail})
                        await asyncio.sleep(2)
                self.save_results("chsi_school_details.json")

            if task in ("specials", "all"):
                logger.info("=== [CHSI] 爬取专业信息 ===")
                schools = await self.crawl_school_list(max_pages=2)
                for school in schools[:max_schools]:
                    if school.get("school_id"):
                        specials = await self.crawl_specials(school["school_id"])
                        for sp in specials:
                            self.add_result({"type": "special", **sp})
                        await asyncio.sleep(2)
                self.save_results("chsi_specials.json")

        finally:
            await self._close_browser()

        return self.get_stats()

    def run(self, **kwargs):
        return asyncio.run(self._run_async(**kwargs))

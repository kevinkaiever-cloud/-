"""
猎聘招聘数据爬虫
数据来源: https://www.liepin.com
获取内容: 中高端职位信息、企业信息
"""
import json
import re
import time
from typing import Optional
from loguru import logger

from .base_spider import BaseSpider
from configs.settings import HOT_COMPANIES, HOT_JOB_TYPES
from utils.helpers import clean_text, safe_int, get_timestamp


class JobsLiepinSpider(BaseSpider):
    """猎聘招聘数据爬虫"""

    name = "jobs_liepin"
    category = "jobs"

    SEARCH_API = "https://api-c.liepin.com/api/com.liepin.searchfront4c.pc-search-job"

    HEADERS = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "application/json, text/plain, */*",
        "Accept-Language": "zh-CN,zh;q=0.9",
        "Content-Type": "application/json;charset=UTF-8",
        "Origin": "https://www.liepin.com",
        "Referer": "https://www.liepin.com/",
        "X-Requested-With": "XMLHttpRequest",
    }

    CITY_CODES = {
        "全国": "",
        "北京": "010",
        "上海": "020",
        "广州": "050020",
        "深圳": "050090",
        "杭州": "070020",
        "成都": "280020",
        "南京": "060020",
        "武汉": "190020",
    }

    def search_jobs(self, keyword: str, city: str = "",
                    page: int = 0, page_size: int = 40) -> list[dict]:
        """搜索职位"""
        payload = {
            "data": {
                "mainSearchPc": {
                    "key": keyword,
                    "dq": city,
                    "currentPage": page,
                    "pageSize": page_size,
                }
            }
        }

        resp = self.fetch(
            self.SEARCH_API,
            method="POST",
            json_data=payload,
            headers=self.HEADERS,
        )

        if not resp:
            return []

        try:
            data = resp.json()
        except json.JSONDecodeError:
            return []

        if data.get("flag") != 1:
            logger.warning(f"[猎聘] 搜索返回异常: {data.get('msg', '')}")
            return []

        job_cards = data.get("data", {}).get("data", {}).get("jobCardList", [])
        jobs = []
        for item in job_cards:
            job_info = item.get("job", {})
            comp_info = item.get("comp", {})

            salary_text = clean_text(job_info.get("salary", ""))
            salary_min, salary_max = self._parse_salary(salary_text)

            job = {
                "search_keyword": keyword,
                "job_id": job_info.get("jobId", ""),
                "title": clean_text(job_info.get("title", "")),
                "salary_text": salary_text,
                "salary_min": salary_min,
                "salary_max": salary_max,
                "location": clean_text(job_info.get("dq", "")),
                "experience": clean_text(job_info.get("requireWorkYears", "")),
                "education": clean_text(job_info.get("requireEduLevel", "")),
                "job_labels": [clean_text(l) for l in job_info.get("labels", []) if l],
                "company": clean_text(comp_info.get("compName", "")),
                "company_size": clean_text(comp_info.get("compScale", "")),
                "company_stage": clean_text(comp_info.get("compStage", "")),
                "industry": clean_text(comp_info.get("compIndustry", "")),
                "publish_date": job_info.get("refreshTime", ""),
                "source": "liepin",
            }
            jobs.append(job)

        logger.info(f"[猎聘] 搜索 '{keyword}' 第{page}页: 获取 {len(jobs)} 个职位")
        return jobs

    @staticmethod
    def _parse_salary(salary_text: str) -> tuple[Optional[int], Optional[int]]:
        if not salary_text:
            return None, None
        match = re.search(r'(\d+)-(\d+)k', salary_text, re.IGNORECASE)
        if match:
            return int(match.group(1)) * 1000, int(match.group(2)) * 1000
        match = re.search(r'(\d+)k-(\d+)k', salary_text, re.IGNORECASE)
        if match:
            return int(match.group(1)) * 1000, int(match.group(2)) * 1000
        match = re.search(r'(\d+)-(\d+)万', salary_text)
        if match:
            return int(float(match.group(1)) * 10000), int(float(match.group(2)) * 10000)
        return None, None

    def crawl_by_keyword(self, keyword: str, cities: list[str] = None,
                          max_pages: int = 5) -> list[dict]:
        if cities is None:
            cities = [""]

        all_jobs = []
        for city in cities:
            city_code = self.CITY_CODES.get(city, city)
            for page in range(0, max_pages):
                jobs = self.search_jobs(keyword, city_code, page)
                all_jobs.extend(jobs)
                if not jobs or len(jobs) < 20:
                    break
                self.polite_delay(2.0, 5.0)

        return all_jobs

    def run(self, task: str = "all", companies: list[str] = None,
            job_types: list[str] = None, max_pages: int = 5, **kwargs):
        logger.info(f"[{self.name}] 开始执行任务: {task}")

        if task in ("companies", "all"):
            target_companies = companies or HOT_COMPANIES[:15]
            logger.info(f"=== [猎聘] 爬取 {len(target_companies)} 家企业 ===")
            for company in target_companies:
                logger.info(f"正在爬取: {company}")
                jobs = self.crawl_by_keyword(company, max_pages=max_pages)
                for job in jobs:
                    self.add_result({"type": "company_job", **job})
                self.polite_delay(3.0, 6.0)
            self.save_results("liepin_company_jobs.json")

        if task in ("job_types", "all"):
            target_types = job_types or HOT_JOB_TYPES[:15]
            logger.info(f"=== [猎聘] 爬取 {len(target_types)} 类职位 ===")
            for jt in target_types:
                logger.info(f"正在爬取: {jt}")
                jobs = self.crawl_by_keyword(jt, max_pages=max_pages)
                for job in jobs:
                    self.add_result({"type": "job_type_search", **job})
                self.polite_delay(3.0, 6.0)
            self.save_results("liepin_job_types.json")

        stats = self.get_stats()
        logger.info(f"[{self.name}] 任务完成: {stats}")
        return stats

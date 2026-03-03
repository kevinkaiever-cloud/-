"""
前程无忧(51job)招聘数据爬虫
数据来源: https://www.51job.com
获取内容: 企业招聘信息、职位详情、薪资范围
"""
import json
import re
import time
from typing import Optional
from loguru import logger

from .base_spider import BaseSpider
from configs.settings import HOT_COMPANIES, HOT_JOB_TYPES
from utils.helpers import clean_text, safe_int, get_timestamp


class Jobs51jobSpider(BaseSpider):
    """前程无忧招聘数据爬虫"""

    name = "jobs_51job"
    category = "jobs"

    SEARCH_API = "https://we.51job.com/api/job/search-pc"
    DETAIL_API = "https://we.51job.com/api/job/detail"

    HEADERS = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "application/json, text/plain, */*",
        "Accept-Language": "zh-CN,zh;q=0.9",
        "Origin": "https://we.51job.com",
        "Referer": "https://we.51job.com/",
        "Content-Type": "application/json",
    }

    # 城市代码映射
    CITY_CODES = {
        "全国": "000000",
        "北京": "010000",
        "上海": "020000",
        "广州": "030200",
        "深圳": "040000",
        "杭州": "080200",
        "成都": "090200",
        "南京": "070200",
        "武汉": "180200",
        "西安": "200200",
    }

    def search_jobs(self, keyword: str, city: str = "000000",
                    page: int = 1, page_size: int = 50) -> list[dict]:
        """搜索职位"""
        payload = {
            "api_key": "51job",
            "timestamp": str(int(time.time())),
            "keyword": keyword,
            "searchType": "2",
            "function": "",
            "industry": "",
            "jobArea": city,
            "jobArea2": "",
            "landmark": "",
            "metro": "",
            "salary": "",
            "workYear": "",
            "degree": "",
            "companyType": "",
            "companySize": "",
            "jobType": "",
            "issueDate": "",
            "sortType": "0",
            "pageNum": str(page),
            "requestId": "",
            "pageSize": str(page_size),
            "source": "1",
            "accountId": "",
            "pageCode": "sou|sou|soulb",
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

        if data.get("status") != "1":
            logger.warning(f"[51job] 搜索返回异常: {data.get('msg', '')}")
            return []

        result_data = data.get("resultbody", {})
        job_list = result_data.get("job", {}).get("items", [])

        jobs = []
        for item in job_list:
            salary_text = clean_text(item.get("providesalaryString", ""))
            salary_min, salary_max = self._parse_salary(salary_text)

            job = {
                "search_keyword": keyword,
                "job_id": item.get("jobId", ""),
                "title": clean_text(item.get("jobName", "")),
                "company": clean_text(item.get("fullCompanyName", "")),
                "company_type": clean_text(item.get("companyTypeString", "")),
                "company_size": clean_text(item.get("companySizeString", "")),
                "industry": clean_text(item.get("companyIndString", "")),
                "salary_text": salary_text,
                "salary_min": salary_min,
                "salary_max": salary_max,
                "location": clean_text(item.get("jobAreaString", "")),
                "experience": clean_text(item.get("workYearString", "")),
                "education": clean_text(item.get("degreeString", "")),
                "job_tags": [clean_text(t) for t in item.get("jobTags", []) if t],
                "welfare_tags": [clean_text(t) for t in item.get("companyTags", []) if t],
                "publish_date": item.get("issueDateString", ""),
                "source": "51job",
            }
            jobs.append(job)

        logger.info(f"[51job] 搜索 '{keyword}' 第{page}页: 获取 {len(jobs)} 个职位")
        return jobs

    @staticmethod
    def _parse_salary(salary_text: str) -> tuple[Optional[int], Optional[int]]:
        if not salary_text:
            return None, None
        # "1-2万/月"
        match = re.search(r'([\d.]+)-([\d.]+)万/月', salary_text)
        if match:
            return int(float(match.group(1)) * 10000), int(float(match.group(2)) * 10000)
        # "8-15千/月"
        match = re.search(r'([\d.]+)-([\d.]+)千/月', salary_text)
        if match:
            return int(float(match.group(1)) * 1000), int(float(match.group(2)) * 1000)
        # "20-40万/年"
        match = re.search(r'([\d.]+)-([\d.]+)万/年', salary_text)
        if match:
            return int(float(match.group(1)) * 10000 / 12), int(float(match.group(2)) * 10000 / 12)
        return None, None

    def crawl_by_company(self, company: str, cities: list[str] = None,
                          max_pages: int = 5) -> list[dict]:
        if cities is None:
            cities = ["000000"]

        all_jobs = []
        for city in cities:
            city_code = self.CITY_CODES.get(city, city)
            for page in range(1, max_pages + 1):
                jobs = self.search_jobs(company, city_code, page)
                all_jobs.extend(jobs)
                if not jobs or len(jobs) < 20:
                    break
                self.polite_delay(2.0, 5.0)

        return all_jobs

    def crawl_by_job_type(self, job_type: str, cities: list[str] = None,
                           max_pages: int = 5) -> list[dict]:
        if cities is None:
            cities = ["全国"]

        all_jobs = []
        for city in cities:
            city_code = self.CITY_CODES.get(city, city)
            for page in range(1, max_pages + 1):
                jobs = self.search_jobs(job_type, city_code, page)
                all_jobs.extend(jobs)
                if not jobs or len(jobs) < 20:
                    break
                self.polite_delay(2.0, 5.0)

        return all_jobs

    def run(self, task: str = "all", companies: list[str] = None,
            job_types: list[str] = None, max_pages: int = 5, **kwargs):
        logger.info(f"[{self.name}] 开始执行任务: {task}")

        if task in ("companies", "all"):
            target_companies = companies or HOT_COMPANIES
            logger.info(f"=== [51job] 爬取 {len(target_companies)} 家企业招聘 ===")
            for company in target_companies:
                logger.info(f"正在爬取: {company}")
                jobs = self.crawl_by_company(company, max_pages=max_pages)
                for job in jobs:
                    self.add_result({"type": "company_job", **job})
                self.polite_delay(3.0, 6.0)
            self.save_results("51job_company_jobs.json")

        if task in ("job_types", "all"):
            target_types = job_types or HOT_JOB_TYPES
            logger.info(f"=== [51job] 爬取 {len(target_types)} 类职位 ===")
            for jt in target_types:
                logger.info(f"正在爬取: {jt}")
                jobs = self.crawl_by_job_type(jt, max_pages=max_pages)
                for job in jobs:
                    self.add_result({"type": "job_type_search", **job})
                self.polite_delay(3.0, 6.0)
            self.save_results("51job_job_types.json")

        stats = self.get_stats()
        logger.info(f"[{self.name}] 任务完成: {stats}")
        return stats

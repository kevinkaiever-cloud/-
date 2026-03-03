"""
中国教育在线(EOL)高考数据爬虫
数据来源: https://gkcx.eol.cn
获取内容: 院校信息、分数线、专业录取数据
"""
import json
import time
import random
from typing import Optional
from loguru import logger

from .base_spider import BaseSpider
from configs.settings import (
    YEARS, PROVINCES, PROVINCE_CODES,
    SUBJECT_TYPES, BATCH_TYPES
)
from utils.helpers import clean_text, safe_int, safe_float, parse_score, parse_rank


class GaokaoEolSpider(BaseSpider):
    """中国教育在线高考数据爬虫"""

    name = "gaokao_eol"
    category = "gaokao"

    API_BASE = "https://api.eol.cn/gkcx/api"
    SCHOOL_LIST_URL = f"{API_BASE}/school/hotlists"
    SCHOOL_DETAIL_URL = f"{API_BASE}/school/detail"
    SCORE_LINE_URL = f"{API_BASE}/school/provincescore"
    SPECIAL_SCORE_URL = f"{API_BASE}/school/specialscore"
    SCHOOL_RANK_URL = f"{API_BASE}/school/ranklist"
    PROVINCE_SCORE_URL = f"{API_BASE}/province/score"

    HEADERS = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "application/json, text/plain, */*",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
        "Origin": "https://gkcx.eol.cn",
        "Referer": "https://gkcx.eol.cn/",
    }

    def _api_request(self, url: str, params: dict = None) -> Optional[dict]:
        resp = self.fetch_json(url, params=params, headers=self.HEADERS)
        if resp and resp.get("code") == "0":
            return resp.get("data")
        if resp:
            logger.warning(f"API返回错误: code={resp.get('code')}, msg={resp.get('message')}")
        return None

    def get_school_list(self, page: int = 1, size: int = 20,
                        province_id: str = "", school_type: str = "") -> list[dict]:
        """获取院校列表"""
        params = {
            "page": page,
            "size": size,
            "sort": "view_total",
            "order": "desc",
            "province_id": province_id,
            "type": school_type,
        }
        data = self._api_request(self.SCHOOL_LIST_URL, params)
        if data and "item" in data:
            schools = []
            for item in data["item"]:
                school = {
                    "school_id": item.get("school_id", ""),
                    "name": clean_text(item.get("name", "")),
                    "province": clean_text(item.get("province_name", "")),
                    "city": clean_text(item.get("city_name", "")),
                    "type": clean_text(item.get("type_name", "")),
                    "level": clean_text(item.get("level_name", "")),
                    "is_985": item.get("f985", 0) == 1,
                    "is_211": item.get("f211", 0) == 1,
                    "is_double_first_class": item.get("dual_class", 0) == 1,
                    "nature": clean_text(item.get("nature_name", "")),
                    "website": item.get("site", ""),
                    "view_total": safe_int(item.get("view_total")),
                }
                schools.append(school)
            logger.info(f"获取到 {len(schools)} 所院校 (page={page})")
            return schools
        return []

    def get_school_score_lines(self, school_id: str, province_id: str = "",
                                year: int = None) -> list[dict]:
        """获取院校在各省的录取分数线"""
        params = {
            "school_id": school_id,
            "province_id": province_id,
        }
        if year:
            params["year"] = year

        data = self._api_request(self.SCORE_LINE_URL, params)
        if data and "item" in data:
            scores = []
            for item in data["item"]:
                score = {
                    "school_id": school_id,
                    "year": safe_int(item.get("year")),
                    "province": clean_text(item.get("province_name", "")),
                    "province_id": item.get("province_id", ""),
                    "subject_type": clean_text(item.get("type_name", "")),
                    "batch": clean_text(item.get("batch_name", "")),
                    "min_score": parse_score(item.get("min")),
                    "max_score": parse_score(item.get("max")),
                    "avg_score": parse_score(item.get("average")),
                    "min_rank": parse_rank(item.get("min_section")),
                    "province_line": parse_score(item.get("proscore")),
                }
                scores.append(score)
            return scores
        return []

    def get_special_score(self, school_id: str, province_id: str = "",
                          year: int = None) -> list[dict]:
        """获取院校专业录取分数"""
        params = {
            "school_id": school_id,
            "province_id": province_id,
        }
        if year:
            params["year"] = year

        data = self._api_request(self.SPECIAL_SCORE_URL, params)
        if data and "item" in data:
            specials = []
            for item in data["item"]:
                special = {
                    "school_id": school_id,
                    "year": safe_int(item.get("year")),
                    "province": clean_text(item.get("province_name", "")),
                    "special_name": clean_text(item.get("spname", "")),
                    "subject_type": clean_text(item.get("type_name", "")),
                    "batch": clean_text(item.get("batch_name", "")),
                    "min_score": parse_score(item.get("min")),
                    "max_score": parse_score(item.get("max")),
                    "avg_score": parse_score(item.get("average")),
                    "min_rank": parse_rank(item.get("min_section")),
                    "plan_count": safe_int(item.get("num")),
                }
                specials.append(special)
            return specials
        return []

    def get_school_rankings(self, ranking_type: str = "soft",
                            page: int = 1, size: int = 100) -> list[dict]:
        """
        获取院校排名
        ranking_type: soft(软科), qs, usnews, the, arwu 等
        """
        params = {
            "page": page,
            "size": size,
            "type": ranking_type,
        }
        data = self._api_request(self.SCHOOL_RANK_URL, params)
        if data and "item" in data:
            rankings = []
            for item in data["item"]:
                ranking = {
                    "rank": safe_int(item.get("ranking")),
                    "school_name": clean_text(item.get("name", "")),
                    "school_id": item.get("school_id", ""),
                    "province": clean_text(item.get("province_name", "")),
                    "type": clean_text(item.get("type_name", "")),
                    "score": safe_float(item.get("score")),
                    "ranking_type": ranking_type,
                    "year": safe_int(item.get("year")),
                }
                rankings.append(ranking)
            return rankings
        return []

    def get_province_score_lines(self, province_id: str, year: int = None) -> list[dict]:
        """获取某省各批次录取控制线"""
        params = {"province_id": province_id}
        if year:
            params["year"] = year

        data = self._api_request(self.PROVINCE_SCORE_URL, params)
        if data and isinstance(data, list):
            lines = []
            for item in data:
                line = {
                    "province_id": province_id,
                    "year": safe_int(item.get("year")),
                    "subject_type": clean_text(item.get("type_name", "")),
                    "batch": clean_text(item.get("batch_name", "")),
                    "score": parse_score(item.get("score")),
                }
                lines.append(line)
            return lines
        return []

    def crawl_all_schools(self, max_pages: int = 50) -> list[dict]:
        """爬取所有院校基本信息"""
        all_schools = []
        for page in range(1, max_pages + 1):
            schools = self.get_school_list(page=page, size=50)
            if not schools:
                break
            all_schools.extend(schools)
            self.polite_delay(1.0, 2.5)
            logger.info(f"已获取 {len(all_schools)} 所院校")
        return all_schools

    def crawl_score_lines_by_province(self, province: str,
                                       years: list[int] = None) -> list[dict]:
        """爬取指定省份的录取分数线"""
        if years is None:
            years = YEARS

        province_id = PROVINCE_CODES.get(province, "")
        if not province_id:
            logger.error(f"未找到省份代码: {province}")
            return []

        all_scores = []
        for year in years:
            lines = self.get_province_score_lines(province_id, year)
            all_scores.extend(lines)
            self.polite_delay(0.8, 2.0)

        logger.info(f"[{province}] 获取到 {len(all_scores)} 条省控线数据")
        return all_scores

    def crawl_school_scores(self, school_id: str, province: str = "",
                            years: list[int] = None) -> dict:
        """爬取院校录取分数线 & 专业分数"""
        if years is None:
            years = YEARS

        province_id = PROVINCE_CODES.get(province, "") if province else ""
        result = {"score_lines": [], "special_scores": []}

        for year in years:
            scores = self.get_school_score_lines(school_id, province_id, year)
            result["score_lines"].extend(scores)
            self.polite_delay(0.5, 1.5)

            specials = self.get_special_score(school_id, province_id, year)
            result["special_scores"].extend(specials)
            self.polite_delay(0.5, 1.5)

        return result

    def run(self, task: str = "all", province: str = "", years: list[int] = None,
            max_schools: int = 100, **kwargs):
        """
        运行爬虫

        task 可选值:
          - "schools": 仅爬取院校列表
          - "province_lines": 爬取省控线
          - "school_scores": 爬取院校分数线
          - "rankings": 爬取院校排名
          - "all": 执行全部任务
        """
        logger.info(f"[{self.name}] 开始执行任务: {task}")

        if task in ("schools", "all"):
            logger.info("=== 爬取院校列表 ===")
            schools = self.crawl_all_schools(max_pages=max_schools // 50 + 1)
            for s in schools:
                self.add_result({"type": "school_info", **s})
            self.save_results(f"schools_{len(schools)}.json")

        if task in ("province_lines", "all"):
            logger.info("=== 爬取省控线 ===")
            provinces = [province] if province else PROVINCES
            for prov in provinces:
                lines = self.crawl_score_lines_by_province(prov, years)
                for line in lines:
                    self.add_result({"type": "province_line", "province": prov, **line})
                self.polite_delay(1.0, 3.0)
            self.save_results("province_lines.json")

        if task in ("school_scores", "all"):
            logger.info("=== 爬取院校录取分数线 ===")
            schools = self.crawl_all_schools(max_pages=2)
            for school in schools[:max_schools]:
                sid = school["school_id"]
                logger.info(f"正在爬取: {school['name']} ({sid})")
                data = self.crawl_school_scores(sid, province, years)
                for s in data["score_lines"]:
                    self.add_result({"type": "score_line", "school_name": school["name"], **s})
                for s in data["special_scores"]:
                    self.add_result({"type": "special_score", "school_name": school["name"], **s})
                self.polite_delay(2.0, 5.0)
            self.save_results("school_scores.json")

        if task in ("rankings", "all"):
            logger.info("=== 爬取院校排名 ===")
            for rtype in ["soft", "qs", "usnews"]:
                rankings = self.get_school_rankings(rtype, size=200)
                for r in rankings:
                    self.add_result({"type": "ranking", **r})
                self.polite_delay(1.0, 2.0)
            self.save_results("rankings.json")

        stats = self.get_stats()
        logger.info(f"[{self.name}] 任务完成: {stats}")
        return stats

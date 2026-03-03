"""
掌上高考数据爬虫
数据来源: https://www.gaokao.cn / https://api.zjzw.cn
获取内容: 院校信息、录取分数线、专业详情、一分一段表
"""
import json
import time
from typing import Optional
from loguru import logger

from .base_spider import BaseSpider
from configs.settings import YEARS, PROVINCES, PROVINCE_CODES, SUBJECT_TYPES
from utils.helpers import clean_text, safe_int, safe_float, parse_score, parse_rank


class GaokaoZhiyuanSpider(BaseSpider):
    """掌上高考数据爬虫"""

    name = "gaokao_zhiyuan"
    category = "gaokao"

    API_BASE = "https://api.zjzw.cn/web/api"
    SCHOOL_LIST_URL = f"{API_BASE}/?keyword=&page={{page}}&province_id=&ranktype=&request_type=1&size=20&top_school_id=&type=&uri=apidata/api/gk/school/lists"
    SCORE_URL = f"{API_BASE}/?local_province_id={{province_id}}&page=1&school_id={{school_id}}&size=100&type={{subject_type}}&uri=apidata/api/gkv3/plan/school&year={{year}}"
    SCORE_LINE_URL = f"{API_BASE}/?local_province_id={{province_id}}&school_id={{school_id}}&size=100&type={{subject_type}}&uri=apidata/api/gk/score/province&year={{year}}"
    SEGMENT_URL = f"{API_BASE}/?local_province_id={{province_id}}&score={{score}}&uri=apidata/api/gk/score/segment&year={{year}}"
    SPECIAL_LIST_URL = f"{API_BASE}/?is_plan=1&keyword=&page={{page}}&school_id={{school_id}}&size=20&uri=apidata/api/gk/school/speciallist"

    HEADERS = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "application/json, text/plain, */*",
        "Origin": "https://www.gaokao.cn",
        "Referer": "https://www.gaokao.cn/",
    }

    def _api_request(self, url: str) -> Optional[dict]:
        resp = self.fetch_json(url, headers=self.HEADERS)
        if resp and resp.get("code") == "0000":
            return resp.get("data")
        if resp:
            logger.warning(f"API返回: code={resp.get('code')}, msg={resp.get('message', '')}")
        return None

    def get_school_list(self, page: int = 1) -> list[dict]:
        """获取院校列表"""
        url = self.SCHOOL_LIST_URL.format(page=page)
        data = self._api_request(url)
        if data and "item" in data:
            schools = []
            for item in data["item"]:
                school = {
                    "school_id": str(item.get("school_id", "")),
                    "name": clean_text(item.get("name", "")),
                    "province": clean_text(item.get("province_name", "")),
                    "city": clean_text(item.get("city_name", "")),
                    "type": clean_text(item.get("type_name", "")),
                    "level": clean_text(item.get("level_name", "")),
                    "nature": clean_text(item.get("nature_name", "")),
                    "is_985": bool(item.get("f985")),
                    "is_211": bool(item.get("f211")),
                    "is_double_first_class": bool(item.get("dual_class")),
                    "belong": clean_text(item.get("belong", "")),
                    "content": clean_text(item.get("content", ""))[:200],
                }
                schools.append(school)
            return schools
        return []

    def get_school_score_line(self, school_id: str, province_id: str,
                               year: int, subject_type: str = "1") -> list[dict]:
        """获取院校在某省某年的录取分数线"""
        url = self.SCORE_LINE_URL.format(
            school_id=school_id, province_id=province_id,
            year=year, subject_type=subject_type
        )
        data = self._api_request(url)
        if data and "item" in data:
            scores = []
            for item in data["item"]:
                score = {
                    "school_id": school_id,
                    "year": year,
                    "province_id": province_id,
                    "subject_type": subject_type,
                    "batch": clean_text(item.get("local_batch_name", "")),
                    "min_score": parse_score(item.get("min")),
                    "avg_score": parse_score(item.get("average")),
                    "min_rank": parse_rank(item.get("min_section")),
                    "province_line": parse_score(item.get("proscore")),
                    "plan_count": safe_int(item.get("num")),
                }
                scores.append(score)
            return scores
        return []

    def get_school_plan(self, school_id: str, province_id: str,
                        year: int, subject_type: str = "1") -> list[dict]:
        """获取院校招生计划（专业及招生人数）"""
        url = self.SCORE_URL.format(
            school_id=school_id, province_id=province_id,
            year=year, subject_type=subject_type
        )
        data = self._api_request(url)
        if data and "item" in data:
            plans = []
            for item in data["item"]:
                plan = {
                    "school_id": school_id,
                    "year": year,
                    "province_id": province_id,
                    "special_name": clean_text(item.get("spname", "")),
                    "batch": clean_text(item.get("local_batch_name", "")),
                    "subject_type": subject_type,
                    "plan_count": safe_int(item.get("num")),
                    "length": clean_text(item.get("length", "")),
                    "tuition": clean_text(item.get("tuition", "")),
                }
                plans.append(plan)
            return plans
        return []

    def get_special_list(self, school_id: str, page: int = 1) -> list[dict]:
        """获取院校专业列表"""
        url = self.SPECIAL_LIST_URL.format(school_id=school_id, page=page)
        data = self._api_request(url)
        if data and "item" in data:
            specials = []
            for item in data["item"]:
                special = {
                    "school_id": school_id,
                    "special_id": str(item.get("special_id", "")),
                    "special_name": clean_text(item.get("special_name", "")),
                    "type_name": clean_text(item.get("type_name", "")),
                    "level": clean_text(item.get("level_name", "")),
                    "limit_year": clean_text(item.get("limit_year", "")),
                    "is_important": bool(item.get("is_important")),
                }
                specials.append(special)
            return specials
        return []

    def get_score_segment(self, province_id: str, year: int, score: int) -> Optional[dict]:
        """获取一分一段表（查询某省某年某分数对应的排名）"""
        url = self.SEGMENT_URL.format(
            province_id=province_id, year=year, score=score
        )
        data = self._api_request(url)
        if data:
            return {
                "province_id": province_id,
                "year": year,
                "score": score,
                "section": data.get("section"),
                "total": data.get("total"),
            }
        return None

    def crawl_all_schools(self, max_pages: int = 100) -> list[dict]:
        all_schools = []
        for page in range(1, max_pages + 1):
            schools = self.get_school_list(page=page)
            if not schools:
                break
            all_schools.extend(schools)
            self.polite_delay(1.0, 2.5)
            if len(all_schools) % 100 == 0:
                logger.info(f"已获取 {len(all_schools)} 所院校")
        return all_schools

    def crawl_score_segment_table(self, province: str, year: int,
                                   score_range: tuple = (300, 750)) -> list[dict]:
        """爬取一分一段表"""
        province_id = PROVINCE_CODES.get(province, "")
        if not province_id:
            return []

        segments = []
        for score in range(score_range[0], score_range[1] + 1):
            seg = self.get_score_segment(province_id, year, score)
            if seg:
                segments.append(seg)
            self.polite_delay(0.3, 0.8)
            if score % 50 == 0:
                logger.info(f"[{province} {year}] 已处理到 {score} 分")

        return segments

    def run(self, task: str = "all", province: str = "", years: list[int] = None,
            max_schools: int = 50, **kwargs):
        """
        运行爬虫

        task: schools / score_lines / plans / specials / segments / all
        """
        logger.info(f"[{self.name}] 开始执行任务: {task}")
        if years is None:
            years = YEARS

        if task in ("schools", "all"):
            logger.info("=== 爬取院校列表 ===")
            schools = self.crawl_all_schools(max_pages=max_schools // 20 + 1)
            for s in schools:
                self.add_result({"type": "school_info", "source": "zhiyuan", **s})
            self.save_results(f"zhiyuan_schools.json")

        if task in ("score_lines", "all"):
            logger.info("=== 爬取院校分数线 ===")
            schools = self.crawl_all_schools(max_pages=3)
            target_provinces = [province] if province else list(PROVINCE_CODES.keys())[:5]

            for school in schools[:max_schools]:
                for prov in target_provinces:
                    pid = PROVINCE_CODES.get(prov, "")
                    for year in years[-3:]:  # 最近3年
                        for stype in ["1", "2"]:
                            lines = self.get_school_score_line(
                                school["school_id"], pid, year, stype
                            )
                            for line in lines:
                                self.add_result({
                                    "type": "score_line",
                                    "source": "zhiyuan",
                                    "school_name": school["name"],
                                    "province": prov,
                                    **line
                                })
                            self.polite_delay(0.5, 1.5)
                self.polite_delay(1.0, 3.0)
            self.save_results("zhiyuan_score_lines.json")

        if task in ("plans", "all"):
            logger.info("=== 爬取招生计划 ===")
            schools = self.crawl_all_schools(max_pages=2)
            target_provinces = [province] if province else list(PROVINCE_CODES.keys())[:3]

            for school in schools[:max_schools]:
                for prov in target_provinces:
                    pid = PROVINCE_CODES.get(prov, "")
                    for year in years[-2:]:
                        plans = self.get_school_plan(
                            school["school_id"], pid, year
                        )
                        for p in plans:
                            self.add_result({
                                "type": "plan",
                                "source": "zhiyuan",
                                "school_name": school["name"],
                                "province": prov,
                                **p
                            })
                        self.polite_delay(0.5, 1.5)
            self.save_results("zhiyuan_plans.json")

        if task in ("segments", "all"):
            logger.info("=== 爬取一分一段表 ===")
            target_provinces = [province] if province else ["北京", "广东", "山东"]
            for prov in target_provinces:
                for year in years[-3:]:
                    segs = self.crawl_score_segment_table(prov, year)
                    for seg in segs:
                        self.add_result({
                            "type": "segment",
                            "source": "zhiyuan",
                            "province": prov,
                            **seg
                        })
            self.save_results("zhiyuan_segments.json")

        stats = self.get_stats()
        logger.info(f"[{self.name}] 任务完成: {stats}")
        return stats

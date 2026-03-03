"""
数据导出模块
支持导出为 CSV / Excel / JSON 格式
"""
import os
import json
from typing import Optional
import pandas as pd
from loguru import logger

from utils.helpers import ensure_dir, get_timestamp, build_data_path
from configs.settings import CSV_ENCODING, EXCEL_ENGINE, OUTPUT_FORMAT


class DataExporter:
    """数据导出器"""

    def __init__(self, category: str = "default"):
        self.category = category

    def load_json_data(self, filepath: str) -> list[dict]:
        try:
            with open(filepath, 'r', encoding='utf-8') as f:
                return json.load(f)
        except (FileNotFoundError, json.JSONDecodeError) as e:
            logger.error(f"加载数据失败: {filepath}, {e}")
            return []

    def export_to_csv(self, data: list[dict], filename: str,
                      columns: list[str] = None) -> Optional[str]:
        if not data:
            logger.warning("没有数据可导出")
            return None

        df = pd.DataFrame(data)
        if columns:
            existing_cols = [c for c in columns if c in df.columns]
            df = df[existing_cols]

        filepath = build_data_path(self.category, filename)
        df.to_csv(filepath, index=False, encoding=CSV_ENCODING)
        logger.info(f"CSV导出成功: {filepath} ({len(df)}行)")
        return filepath

    def export_to_excel(self, data: list[dict], filename: str,
                        sheet_name: str = "Sheet1",
                        columns: list[str] = None) -> Optional[str]:
        if not data:
            logger.warning("没有数据可导出")
            return None

        df = pd.DataFrame(data)
        if columns:
            existing_cols = [c for c in columns if c in df.columns]
            df = df[existing_cols]

        filepath = build_data_path(self.category, filename)
        df.to_excel(filepath, index=False, sheet_name=sheet_name, engine=EXCEL_ENGINE)
        logger.info(f"Excel导出成功: {filepath} ({len(df)}行)")
        return filepath

    def export_to_excel_multi_sheet(self, data_dict: dict[str, list[dict]],
                                     filename: str) -> Optional[str]:
        """多 sheet 导出到同一 Excel 文件"""
        filepath = build_data_path(self.category, filename)

        with pd.ExcelWriter(filepath, engine=EXCEL_ENGINE) as writer:
            for sheet_name, data in data_dict.items():
                if data:
                    df = pd.DataFrame(data)
                    safe_name = sheet_name[:31]  # Excel sheet名最长31字符
                    df.to_excel(writer, index=False, sheet_name=safe_name)
                    logger.info(f"  Sheet '{safe_name}': {len(df)} 行")

        logger.info(f"多Sheet Excel导出成功: {filepath}")
        return filepath

    def auto_export(self, data: list[dict], name: str,
                    output_format: str = None):
        """自动根据配置导出数据"""
        fmt = output_format or OUTPUT_FORMAT

        if fmt in ("csv", "both"):
            self.export_to_csv(data, f"{name}.csv")
        if fmt in ("excel", "both"):
            self.export_to_excel(data, f"{name}.xlsx")
        if fmt == "json":
            filepath = build_data_path(self.category, f"{name}.json")
            with open(filepath, 'w', encoding='utf-8') as f:
                json.dump(data, f, ensure_ascii=False, indent=2)
            logger.info(f"JSON导出成功: {filepath}")


class GaokaoExporter(DataExporter):
    """高考数据专用导出器"""

    def __init__(self):
        super().__init__(category="gaokao")

    SCHOOL_COLUMNS = [
        "name", "province", "city", "type", "level",
        "is_985", "is_211", "is_double_first_class", "nature", "website"
    ]

    SCORE_LINE_COLUMNS = [
        "school_name", "year", "province", "subject_type", "batch",
        "min_score", "max_score", "avg_score", "min_rank", "province_line"
    ]

    SPECIAL_SCORE_COLUMNS = [
        "school_name", "year", "province", "special_name",
        "subject_type", "batch", "min_score", "max_score", "avg_score", "min_rank"
    ]

    RANKING_COLUMNS = [
        "rank", "school_name", "province", "type", "score", "ranking_type", "year"
    ]

    PROVINCE_LINE_COLUMNS = [
        "province", "year", "subject_type", "batch", "score"
    ]

    def export_all(self, data: list[dict]):
        """分类导出所有高考数据"""
        school_info = [d for d in data if d.get("type") == "school_info"]
        score_lines = [d for d in data if d.get("type") == "score_line"]
        special_scores = [d for d in data if d.get("type") == "special_score"]
        rankings = [d for d in data if d.get("type") == "ranking"]
        province_lines = [d for d in data if d.get("type") == "province_line"]
        segments = [d for d in data if d.get("type") == "segment"]
        plans = [d for d in data if d.get("type") == "plan"]

        ts = get_timestamp()

        if school_info:
            self.auto_export(school_info, f"院校信息_{ts}")
        if score_lines:
            self.auto_export(score_lines, f"录取分数线_{ts}")
        if special_scores:
            self.auto_export(special_scores, f"专业分数线_{ts}")
        if rankings:
            self.auto_export(rankings, f"院校排名_{ts}")
        if province_lines:
            self.auto_export(province_lines, f"省控线_{ts}")
        if segments:
            self.auto_export(segments, f"一分一段表_{ts}")
        if plans:
            self.auto_export(plans, f"招生计划_{ts}")

        all_data = {
            "院校信息": school_info,
            "录取分数线": score_lines,
            "专业分数线": special_scores,
            "院校排名": rankings,
            "省控线": province_lines,
            "一分一段表": segments,
            "招生计划": plans,
        }
        non_empty = {k: v for k, v in all_data.items() if v}
        if non_empty:
            self.export_to_excel_multi_sheet(non_empty, f"高考数据汇总_{ts}.xlsx")


class JobExporter(DataExporter):
    """招聘数据专用导出器"""

    def __init__(self):
        super().__init__(category="jobs")

    JOB_COLUMNS = [
        "title", "company", "salary_text", "salary_min", "salary_max",
        "location", "experience", "education", "industry",
        "publish_date", "source", "search_keyword"
    ]

    def export_all(self, data: list[dict]):
        """分类导出所有招聘数据"""
        company_jobs = [d for d in data if d.get("type") == "company_job"]
        type_jobs = [d for d in data if d.get("type") == "job_type_search"]

        ts = get_timestamp()

        if company_jobs:
            self.auto_export(company_jobs, f"企业招聘_{ts}")

            by_source = {}
            for job in company_jobs:
                src = job.get("source", "unknown")
                by_source.setdefault(src, []).append(job)
            for src, jobs in by_source.items():
                self.auto_export(jobs, f"企业招聘_{src}_{ts}")

        if type_jobs:
            self.auto_export(type_jobs, f"职位类型搜索_{ts}")

        all_data = {
            "企业招聘": company_jobs,
            "职位搜索": type_jobs,
        }
        non_empty = {k: v for k, v in all_data.items() if v}
        if non_empty:
            self.export_to_excel_multi_sheet(non_empty, f"招聘数据汇总_{ts}.xlsx")

"""
通用工具函数
"""
import os
import re
import time
import random
import hashlib
import json
from datetime import datetime
from typing import Optional
from loguru import logger

from configs.settings import USER_AGENTS, DATA_DIR


def get_random_ua() -> str:
    return random.choice(USER_AGENTS)


def get_headers(referer: str = "") -> dict:
    headers = {
        "User-Agent": get_random_ua(),
        "Accept": "application/json, text/plain, */*",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
        "Accept-Encoding": "gzip, deflate, br",
        "Connection": "keep-alive",
    }
    if referer:
        headers["Referer"] = referer
    return headers


def random_sleep(min_sec: float = 1.0, max_sec: float = 3.0):
    delay = random.uniform(min_sec, max_sec)
    time.sleep(delay)


def ensure_dir(path: str):
    os.makedirs(path, exist_ok=True)
    return path


def clean_text(text: str) -> str:
    if not text:
        return ""
    text = re.sub(r'\s+', ' ', text).strip()
    text = re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]', '', text)
    return text


def safe_int(value, default: int = 0) -> int:
    if value is None:
        return default
    try:
        cleaned = re.sub(r'[^\d.-]', '', str(value))
        return int(float(cleaned)) if cleaned else default
    except (ValueError, TypeError):
        return default


def safe_float(value, default: float = 0.0) -> float:
    if value is None:
        return default
    try:
        cleaned = re.sub(r'[^\d.-]', '', str(value))
        return float(cleaned) if cleaned else default
    except (ValueError, TypeError):
        return default


def md5_hash(text: str) -> str:
    return hashlib.md5(text.encode('utf-8')).hexdigest()


def get_timestamp() -> str:
    return datetime.now().strftime("%Y%m%d_%H%M%S")


def build_data_path(category: str, filename: str) -> str:
    """构建数据文件路径"""
    dir_path = os.path.join(DATA_DIR, category)
    ensure_dir(dir_path)
    return os.path.join(dir_path, filename)


def load_json_file(filepath: str) -> Optional[dict]:
    try:
        with open(filepath, 'r', encoding='utf-8') as f:
            return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError) as e:
        logger.warning(f"加载JSON文件失败: {filepath}, 错误: {e}")
        return None


def save_json_file(data, filepath: str):
    ensure_dir(os.path.dirname(filepath))
    with open(filepath, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    logger.info(f"数据已保存至: {filepath}")


def parse_score(score_str: str) -> Optional[int]:
    """解析分数字符串"""
    if not score_str:
        return None
    score_str = clean_text(str(score_str))
    match = re.search(r'(\d{2,3})', score_str)
    if match:
        score = int(match.group(1))
        if 100 <= score <= 750:
            return score
    return None


def parse_rank(rank_str: str) -> Optional[int]:
    """解析排名字符串"""
    if not rank_str:
        return None
    rank_str = re.sub(r'[,，\s]', '', str(rank_str))
    match = re.search(r'(\d+)', rank_str)
    return int(match.group(1)) if match else None


def rate_limit_decorator(min_interval: float = 1.0):
    """速率限制装饰器"""
    last_call_time = [0.0]

    def decorator(func):
        def wrapper(*args, **kwargs):
            elapsed = time.time() - last_call_time[0]
            if elapsed < min_interval:
                time.sleep(min_interval - elapsed)
            last_call_time[0] = time.time()
            return func(*args, **kwargs)
        return wrapper
    return decorator

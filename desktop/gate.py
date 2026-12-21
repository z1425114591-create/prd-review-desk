#!/usr/bin/env python3
"""离线核验 Reviewer 记录与同批预审 数据。仅使用 Python 3.9+ 标准库。"""
import argparse
import hashlib
import json
from datetime import datetime
from pathlib import Path
import re
import sys

PLATFORMS = ("iOS", "Android", "PC")
READY, WAIT, ASK = "可提需", "待核实", "需补决策"



def distinct(pairs):
    obj = {}
    for key, value in pairs:
        if key in obj:
            raise ValueError(f"JSON 重复键 {key}")
        obj[key] = value
    return obj


def load(path):
    return json.loads(Path(path).read_bytes().decode("utf-8-sig"), object_pairs_hook=distinct)


def good(s):
    return (isinstance(s, str) and bool(s.strip()) and
            s.strip().lower() not in {"-", "无", "待补", "待定", "未知", "tbd", "n/a", "null",
                                      "unknown", "未确认", "待确认", "待核实", "关键词命中", "仅命中", "未核实",
                                      "develop", "main", "master", "dev_work"})


def oid(s):
    return good(s) and bool(re.fullmatch("[a-f0-9]{40}(?:[a-f0-9]{24})?", s)) and int(s, 16) != 0


def array(a, name, empty=False):
    if (not isinstance(a, list) or not (a or empty) or
            not all(good(v) for v in a) or len(a) != len(set(a))):
        raise ValueError(name + " 须为无重复的有效文本数组")
    return set(a)


def shape(r):
    if not isinstance(r, dict) or not all(good(r.get(k)) for k in ("需求", "审查依据")):
        raise ValueError("缺需求或审查依据")
    for k in ("产品阻断", "待核实", "已决"):
        array(r.get(k, [] if k == "已决" else None), k, True)
    if set(r["产品阻断"]) & set(r.get("已决", [])):
        raise ValueError("同一事项同时标已决和产品阻断")
    p = r.get("预审")
    if not isinstance(p, dict) or not p or not set(p) <= set(PLATFORMS):
        raise ValueError("预审须按 iOS / Android / PC 逐端列出")
    if any(v not in ("已核实", WAIT) for v in p.values()):
        raise ValueError("预审状态只能是已核实或待核实")
    # 旧样例可回读，缺范围时不允许判为可提需。
    scope = r.get("必要入口")
    if scope is None:
        return {}
    if not isinstance(scope, dict) or not scope or not set(scope) <= set(PLATFORMS):
        raise ValueError("必要入口须逐端列出")
    return {k: array(v, k + " 入口") for k, v in scope.items()}


def read_run(directory):
    # 路径由调用者显式指定。审查记录不能指示脚本访问任意文件或执行命令。
    root = Path(directory)
    batch = {}
    for key in ("inspect", "sync", "releases", "evidence"):
        data = (root / (key + ".json")).read_bytes()
        batch[key] = json.loads(data.decode("utf-8-sig"), object_pairs_hook=distinct)
        batch[key + "_hash"] = hashlib.sha256(data).hexdigest()
    return batch


def check_batch(batch):
    times = []
    for name, stage in (("inspect", "inspect"), ("sync", "sync"), ("evidence", "scan")):
        f = batch[name]
        if f["stage"] != stage or not isinstance(f["platforms"], dict):
            raise ValueError("预审 阶段不匹配")
        if name != "inspect" and f["inspection_id"] != batch["inspect_hash"]:
            raise ValueError("非同一轮 inspect")
        t = datetime.fromisoformat(f["time"].replace("Z", "+00:00"))
        if t.tzinfo is None:
            raise ValueError("预审时间缺时区")
        times.append(t)
    if times != sorted(times):
        raise ValueError("预审时间倒置")
    for key in ("sync", "releases"):
        binding = batch["evidence"].get(key + "_id")
        if binding is not None and binding != batch[key + "_hash"]:
            raise ValueError("预审 文件已变化 " + key)


def verify_platform(batch, label, detail, required):
    key = label.lower()
    i, s, e = [batch[k]["platforms"][key] for k in ("inspect", "sync", "evidence")]
    if any(part.get("error") for part in (i, s, e)):
        raise ValueError("预审 该端存在错误")
    for field in ("path", "origin_id", "rules"):
        if i[field] != s[field] or i[field] != e[field]:
            raise ValueError("路径、远端或规则发生变化")
    if not good(i["path"]) or not oid(i["origin_id"]) or not isinstance(i["rules"], dict):
        raise ValueError("缺仓库身份")
    rel = batch["releases"][key]
    if rel.get("confirmed") is not True or not oid(rel.get("sha")):
        raise ValueError("未确认发布记录或缺完整提交")
    ref = rel["ref"]
    if not (good(ref) and re.fullmatch(r"refs/(tags|heads)/\S+", ref) and oid(s["refs"].get(ref))):
        raise ValueError("发布引用不在本次同步结果")
    # 预审 的 scan 校验带注释标签和分支祖先。不能把标签对象或分支尖端强当发布提交。
    for name, field in (("版本", "version"), ("提交", "sha"), ("引用", "ref"), ("发布记录", "record")):
        if not good(rel[field]) or detail.get(name) != rel[field]:
            raise ValueError("审查与发布记录不符或为空 " + name)
        if field != "record" and e.get(field) != rel[field]:
            raise ValueError("扫描和发布记录不符 " + name)
    if not re.search(r"\d", rel["version"]):
        raise ValueError("缺版本号")
    if detail.get("仓库") != i["path"] or detail.get("扫描时间") != batch["evidence"]["time"]:
        raise ValueError("审查未绑定本轮仓库或扫描时间")
    matches = e["matches"]
    term = detail.get("线索词")
    if not good(term) or term not in batch["evidence"]["terms"] or term not in matches:
        raise ValueError("缺同一需求的扫描词")
    hit = matches[term]
    if not (type(hit["lines"]) is int and hit["lines"] > 0 and
            type(hit["files"]) is int and 0 < hit["files"] <= hit["lines"] and
            any(good(loc.get("file")) and type(loc.get("line")) is int and loc["line"] > 0
                for loc in hit["locations"])):
        raise ValueError("无有效命中位置")
    paths = detail.get("路径与行为")
    if not isinstance(paths, dict) or set(paths) != required:
        raise ValueError("调用链未覆盖全部必要入口")
    for entry, row in paths.items():
        fields = ("定位", "条件与动作", "状态与调用", "结果与返回", "与目标差异", "验收")
        if not isinstance(row, dict) or not all(good(row.get(k)) for k in fields):
            raise ValueError(entry + " 缺行为或验收证据")
        if not re.search(r"[^\s]+\.\w+(?::[1-9]\d*|#\S+)", row["定位"]):
            raise ValueError(entry + " 缺文件及行号或符号")
    if detail.get("已复核调用链") is not True or detail.get("已核发布与适用范围") is not True:
        raise ValueError("仅有扫描结果，尚未复核发布适用性和逐入口调用链")
    return i["path"]


def review(r, batch=None):
    scope = shape(r)
    notes = list(r["待核实"])
    statuses = r["预审"]
    if not scope or set(statuses) != set(scope):
        notes.append("必要端与预审不齐")
    exclusions = r.get("排除依据", {})
    if (not isinstance(exclusions, dict) or set(exclusions) != set(PLATFORMS) - set(scope)
            or not all(good(x) for x in exclusions.values())):
        notes.append("需逐端说明排除依据")
    if not batch:
        notes.append("缺同批预审证据")
    else:
        try:
            check_batch(batch)
        except (KeyError, TypeError, ValueError, AttributeError) as exc:
            notes.append("预审 批次不可用 " + str(exc))
            batch = None
    seen = set()
    for label, status in statuses.items():
        if status == WAIT:
            reason = ""
            if batch:
                try:
                    rel = batch["releases"][label.lower()]
                    scan = batch["evidence"]["platforms"][label.lower()]
                    if rel.get("confirmed") is not True:
                        reason = "（发布映射未确认）"
                    elif scan.get("error") or scan.get("sha") != rel.get("sha"):
                        reason = "（扫描失败或提交不匹配）"
                    else:
                        reason = "（仍须逐入口核实）"
                except (KeyError, TypeError, AttributeError):
                    reason = "（缺发布或扫描记录）"
            notes.append(label + " 预审待核实" + reason)
        elif batch:
            try:
                repo = verify_platform(batch, label, r.get("逐端证据", {})[label], scope[label])
                if repo in seen:
                    raise ValueError("同一仓库路径被用作多个端")
                seen.add(repo)
            except (KeyError, TypeError, ValueError, AttributeError) as exc:
                notes.append(label + " 证据不足 " + str(exc))
    return (ASK if r["产品阻断"] else WAIT if notes else READY), notes


def decide(report, batch=None):
    return review(report, batch)[0]



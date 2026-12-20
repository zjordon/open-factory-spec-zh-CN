// 终端输出：把一组“上游行 / 译文行”的校验结果打印成能读的报告。
// 输出转码（UTF-8 到 GBK）在 lib.mjs 里统一处理，这里只负责排版。

const clip = (s, n) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n)}…` : t;
};

const MAX_SHOWN = 12;

export function printResult(id, label, { problems, warnings }) {
  if (problems.length) {
    console.log(`× ${id} ${label} — ${problems.length} 个问题`);
    for (const p of problems.slice(0, MAX_SHOWN)) {
      console.log(`  L${p.line}: ${p.msg}`);
      if (p.src !== undefined) console.log(`     源: ${clip(p.src, 110)}`);
      if (p.zh !== undefined) console.log(`     译: ${clip(p.zh, 110)}`);
    }
    if (problems.length > MAX_SHOWN) console.log(`  …另有 ${problems.length - MAX_SHOWN} 个问题`);
  } else {
    console.log(`√ ${id} ${label}`);
  }
  for (const w of warnings) console.log(`  ! L${w.line} ${w.msg}`);
}

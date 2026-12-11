/* ==========================================================================
   操作系统 · 期末讲义交互脚本（纯原生 JS，离线 file:// 完美运行）
   ========================================================================== */

(function () {
  "use strict";

  const THEME_KEY = "os-review-theme";
  const BANK_KEY = "os-review-bank-state-v1";
  const BIGQ_DRAFT_KEY = "os-review-bigq-drafts-v1";
  const BIGQ_DONE_KEY = "os-review-bigq-done-v1";

  /* 1. 亮/暗主题初始化与切换 */
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    const btn = document.getElementById("theme-btn");
    if (btn) {
      btn.setAttribute("aria-label", theme === "dark" ? "切换亮色模式" : "切换深色模式");
      btn.setAttribute("title", theme === "dark" ? "切换亮色模式" : "切换深色模式");
      btn.innerHTML = theme === "dark"
        ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>'
        : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
    }
  }

  const savedTheme = localStorage.getItem(THEME_KEY) || "light";
  applyTheme(savedTheme);

  const themeBtn = document.getElementById("theme-btn");
  if (themeBtn) {
    themeBtn.addEventListener("click", () => {
      const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      localStorage.setItem(THEME_KEY, next);
      applyTheme(next);
    });
  }

  /* 2. 打印/导出 PDF */
  const printBtn = document.getElementById("print-btn");
  if (printBtn) {
    printBtn.addEventListener("click", () => {
      document.querySelectorAll("details").forEach(d => d.setAttribute("open", ""));
      window.print();
    });
  }

  /* 3. 移动端侧边栏抽屉 */
  const sidebar = document.getElementById("sidebar");
  const scrim = document.getElementById("scrim");
  const menuBtn = document.getElementById("menu-btn");

  function setDrawer(open) {
    if (!sidebar || !scrim) return;
    sidebar.classList.toggle("is-open", open);
    scrim.classList.toggle("is-open", open);
  }

  if (menuBtn) menuBtn.addEventListener("click", () => setDrawer(!sidebar.classList.contains("is-open")));
  if (scrim) scrim.addEventListener("click", () => setDrawer(false));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") setDrawer(false);
  });

  /* 4. 顶部 & 侧栏双阅读进度条 + 回到顶部按钮 */
  const barFill = document.getElementById("reading-fill");
  const miniBar = document.getElementById("minibar");
  const miniPct = document.getElementById("minipct");
  const backTop = document.getElementById("back-top");

  function updateScrollProgress() {
    const doc = document.documentElement;
    const max = Math.max(1, doc.scrollHeight - window.innerHeight);
    const pct = Math.min(100, Math.max(0, Math.round((window.scrollY / max) * 100)));
    if (barFill) barFill.style.width = pct + "%";
    if (miniBar) miniBar.style.width = pct + "%";
    if (miniPct) miniPct.textContent = pct + "%";
    if (backTop) backTop.classList.toggle("is-visible", window.scrollY > 560);
  }

  window.addEventListener("scroll", updateScrollProgress, { passive: true });
  window.addEventListener("resize", updateScrollProgress, { passive: true });
  updateScrollProgress();

  if (backTop) {
    backTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
  }

  /* 5. 章节页「本章目录」滚动高亮 */
  const tocLinks = Array.from(document.querySelectorAll(".toc-link"));
  if (tocLinks.length > 0 && "IntersectionObserver" in window) {
    const targets = tocLinks
      .map(a => document.querySelector(a.getAttribute("href")))
      .filter(Boolean);

    const io = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const id = "#" + entry.target.id;
          tocLinks.forEach(l => l.classList.toggle("is-active", l.getAttribute("href") === id));
        }
      });
    }, { rootMargin: "-70px 0px -65% 0px", threshold: 0 });

    targets.forEach(t => io.observe(t));
  }

  /* ==========================================================================
     6. 真题题库交互引擎 (bank.html)
     ========================================================================== */
  if (document.body.getAttribute("data-page") === "bank" && Array.isArray(window.OS_BANK)) {
    const ALL_Q = window.OS_BANK;
    const chRow = document.getElementById("bank-ch-chips");
    const typeRow = document.getElementById("bank-type-chips");
    const metaEl = document.getElementById("bank-meta-text");
    const listEl = document.getElementById("bank-list");
    const resetBtn = document.getElementById("bank-reset");

    let curCh = "all";
    let curType = "all";
    let curSrc = "all";
    let state = {};
    try {
      state = JSON.parse(localStorage.getItem(BANK_KEY) || "{}");
    } catch (_) { state = {}; }

    function saveState() {
      localStorage.setItem(BANK_KEY, JSON.stringify(state));
    }

    const CH_LABELS = [
      ["all", "全部"],
      ["ch01", "01 引论"],
      ["ch02", "02 进程"],
      ["ch03", "03 调度"],
      ["ch04", "04 同步死锁"],
      ["ch05", "05 基本存储"],
      ["ch06", "06 虚拟存储"],
      ["ch08", "08/09 文件磁盘"],
      ["rev14", "1-4章综合"]
    ];

    const TYPE_LABELS = [
      ["all", "全部题型"],
      ["single", "单选"],
      ["multi", "多选"],
      ["judge", "判断"],
      ["fill", "填空"]
    ];

    const SRC_LABELS = [
      ["all", "全部来源"],
      ["unit", "学习通测试"],
      ["quiz", "雨课堂练习"],
      ["wrong", "只看错题"]
    ];

    function normFill(s) {
      return String(s || "").trim().replace(/\s+/g, "").toLowerCase();
    }

    function getFiltered() {
      return ALL_Q.filter(q => {
        if (curCh !== "all" && q.ch !== curCh) return false;
        if (curType !== "all" && q.type !== curType) return false;
        if (curSrc === "unit" && q.srcType !== "unit") return false;
        if (curSrc === "quiz" && q.srcType !== "quiz") return false;
        if (curSrc === "wrong") {
          const st = state[q.id];
          if (!st || st.correct) return false;
        }
        return true;
      });
    }

    function renderChips() {
      chRow.innerHTML = CH_LABELS.map(([k, lbl]) => {
        const cnt = k === "all" ? ALL_Q.length : ALL_Q.filter(q => q.ch === k).length;
        return `<button class="chip ${curCh === k ? "is-active" : ""}" data-ch="${k}">${lbl} <span class="cnt">${cnt}</span></button>`;
      }).join("");

      const wrongCnt = ALL_Q.filter(q => state[q.id] && !state[q.id].correct).length;
      typeRow.innerHTML =
        TYPE_LABELS.map(([k, lbl]) =>
          `<button class="chip ${curType === k ? "is-active" : ""}" data-type="${k}">${lbl}</button>`
        ).join("") +
        '<span style="width:1px;height:18px;background:var(--line2);margin:0 4px;"></span>' +
        SRC_LABELS.map(([k, lbl]) => {
          const extra = k === "wrong" ? ` <span class="cnt">${wrongCnt}</span>` : "";
          return `<button class="chip ${curSrc === k ? "is-active" : ""}" data-src="${k}">${lbl}${extra}</button>`;
        }).join("");

      chRow.querySelectorAll("[data-ch]").forEach(b => b.addEventListener("click", () => {
        curCh = b.getAttribute("data-ch");
        renderAll();
      }));
      typeRow.querySelectorAll("[data-type]").forEach(b => b.addEventListener("click", () => {
        curType = b.getAttribute("data-type");
        renderAll();
      }));
      typeRow.querySelectorAll("[data-src]").forEach(b => b.addEventListener("click", () => {
        curSrc = b.getAttribute("data-src");
        renderAll();
      }));
    }

    function typeName(t) {
      return { single: "单选", multi: "多选", judge: "判断", fill: "填空" }[t] || t;
    }

    function escapeHtml(str) {
      return String(str).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    }

    function renderList() {
      const qs = getFiltered();
      const done = qs.filter(q => state[q.id]).length;
      const right = qs.filter(q => state[q.id] && state[q.id].correct).length;
      metaEl.innerHTML = `本页 <strong>${qs.length}</strong> 题 · 已做 <strong>${done}</strong> · 答对 <strong>${right}</strong>`;

      if (qs.length === 0) {
        listEl.innerHTML = '<div class="callout callout-note">当前筛选条件下暂无题目（如果点了「只看错题」，说明还没有做错的题，继续保持！）。</div>';
        return;
      }

      const LETTERS = ["A", "B", "C", "D", "E", "F"];
      listEl.innerHTML = qs.map((q, idx) => {
        const st = state[q.id];
        const cardCls = st ? (st.correct ? "qcard is-right" : "qcard is-wrong") : "qcard";
        const statusHtml = st
          ? (st.correct ? '<span class="qstatus ok">✓ 答对</span>' : '<span class="qstatus bad">✗ 答错</span>')
          : "";
        const fixBadge = q.wasWrongInShot ? '<span class="exam-badge fix">原截图曾错选</span>' : "";
        let bodyHtml = "";

        if (q.type === "single" || q.type === "judge") {
          const opts = q.type === "judge" ? ["正确 (✓)", "错误 (✕)"] : q.opts;
          bodyHtml = `<div class="qopts">${opts.map((opt, oi) => {
            const L = LETTERS[oi];
            let cls = "qopt";
            let tag = "";
            if (st) {
              if (L === q.ans) {
                cls += " is-correct";
                tag = st.val === L ? "你的选择 ✓" : "正确答案";
              } else if (st.val === L) {
                cls += " is-wrong-pick";
                tag = "你的选择 ✗";
              }
            }
            return `<button class="${cls}" data-qid="${q.id}" data-opt="${L}" ${st ? "disabled" : ""}>
              <span class="qopt-letter">${L}</span>
              <span>${escapeHtml(opt)}</span>
              ${tag ? `<span class="qopt-tag">${tag}</span>` : ""}
            </button>`;
          }).join("")}</div>`;
        } else if (q.type === "multi") {
          const pickedArr = st ? st.val : [];
          bodyHtml = `<div class="qopts">${q.opts.map((opt, oi) => {
            const L = LETTERS[oi];
            let cls = "qopt";
            let tag = "";
            if (st) {
              const inAns = q.ans.includes(L);
              const inPick = pickedArr.includes(L);
              if (inAns) {
                cls += " is-correct";
                tag = inPick ? "已选 ✓" : "漏选";
              } else if (inPick) {
                cls += " is-wrong-pick";
                tag = "错选 ✗";
              }
            }
            return `<button class="${cls}" data-qid="${q.id}" data-mopt="${L}" ${st ? "disabled" : ""}>
              <span class="qopt-letter">${L}</span>
              <span>${escapeHtml(opt)}</span>
              ${tag ? `<span class="qopt-tag">${tag}</span>` : ""}
            </button>`;
          }).join("")}</div>
          ${!st ? `<div class="qaction-row"><button class="btn btn-primary" style="padding:7px 14px;font-size:13px;" data-submit-multi="${q.id}">判定多选</button></div>` : ""}`;
        } else if (q.type === "fill") {
          const val = st ? st.val : "";
          bodyHtml = `<div class="qfill-row">
            <input type="text" class="qfill-input" data-fill-input="${q.id}" value="${escapeHtml(val)}" placeholder="输入你的答案后点击对答案..." ${st ? "disabled" : ""}>
            ${!st ? `<button class="btn btn-primary" style="padding:8px 14px;font-size:13px;" data-submit-fill="${q.id}">对答案</button>` : ""}
          </div>`;
        }

        const ansDisplay = q.type === "judge" ? (q.ans === "A" ? "正确 (✓)" : "错误 (✕)") : q.ans;
        const explainHtml = st ? `<div class="qexplain"><strong>标准答案：${escapeHtml(ansDisplay)}</strong><br>${escapeHtml(q.exp)}</div>` : "";

        return `<article class="${cardCls}" id="card-${q.id}">
          <div class="qhead">
            <div class="qmeta-left">
              <span class="qnum">${String(idx + 1).padStart(2, "0")}</span>
              <span class="qtype">${typeName(q.type)}</span>
              <span class="qsrc">${escapeHtml(q.src)}</span>
              ${fixBadge}
            </div>
            ${statusHtml}
          </div>
          <div class="qstem">${escapeHtml(q.q)}</div>
          ${bodyHtml}
          ${explainHtml}
        </article>`;
      }).join("");

      // 绑定单选与判断
      listEl.querySelectorAll("[data-opt]").forEach(btn => {
        btn.addEventListener("click", () => {
          const qid = btn.getAttribute("data-qid");
          const opt = btn.getAttribute("data-opt");
          const q = ALL_Q.find(x => x.id === qid);
          if (!q || state[qid]) return;
          state[qid] = { val: opt, correct: opt === q.ans };
          saveState();
          renderAll();
        });
      });

      // 绑定多选勾选
      listEl.querySelectorAll("[data-mopt]").forEach(btn => {
        btn.addEventListener("click", () => {
          btn.classList.toggle("is-picked");
        });
      });

      // 绑定多选提交
      listEl.querySelectorAll("[data-submit-multi]").forEach(btn => {
        btn.addEventListener("click", () => {
          const qid = btn.getAttribute("data-submit-multi");
          const q = ALL_Q.find(x => x.id === qid);
          if (!q || state[qid]) return;
          const card = document.getElementById("card-" + qid);
          const picked = Array.from(card.querySelectorAll("[data-mopt].is-picked"))
            .map(el => el.getAttribute("data-mopt"))
            .sort()
            .join("");
          if (!picked) { alert("请先至少选择一个选项！"); return; }
          const target = q.ans.split("").sort().join("");
          state[qid] = { val: picked, correct: picked === target };
          saveState();
          renderAll();
        });
      });

      // 绑定填空提交
      listEl.querySelectorAll("[data-submit-fill]").forEach(btn => {
        btn.addEventListener("click", () => {
          const qid = btn.getAttribute("data-submit-fill");
          const q = ALL_Q.find(x => x.id === qid);
          const inp = listEl.querySelector(`[data-fill-input="${qid}"]`);
          if (!q || !inp || state[qid]) return;
          const val = inp.value.trim();
          const accepted = (q.accept || [q.ans]).map(normFill);
          state[qid] = { val: val || "(未填写)", correct: accepted.includes(normFill(val)) };
          saveState();
          renderAll();
        });
      });
    }

    function renderAll() {
      renderChips();
      renderList();
    }

    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        if (confirm("确定要清空所有客观题的作答记录吗？")) {
          state = {};
          saveState();
          renderAll();
        }
      });
    }

    renderAll();
  }

  /* ==========================================================================
     7. 机试大题专练 & 往年真题交互引擎 (bigq.html / past-exam.html)
     ========================================================================== */
  const curPage = document.body.getAttribute("data-page");
  if (curPage === "bigq" || curPage === "past-exam") {
    const chChips = document.querySelectorAll("[data-bigq-ch]");
    const cards = Array.from(document.querySelectorAll(".bigq-card"));
    const metaText = document.getElementById("bigq-meta-text");
    const resetBigq = document.getElementById("bigq-reset");

    let drafts = {};
    let doneMap = {};
    try { drafts = JSON.parse(localStorage.getItem(BIGQ_DRAFT_KEY) || "{}"); } catch (_) {}
    try { doneMap = JSON.parse(localStorage.getItem(BIGQ_DONE_KEY) || "{}"); } catch (_) {}

    let curFilter = "all";

    function updateBigqView() {
      let visible = 0, mastered = 0;
      cards.forEach(c => {
        const ch = c.getAttribute("data-ch");
        const isFix = c.getAttribute("data-fix") === "1";
        const id = c.getAttribute("data-id");
        const show =
          curFilter === "all" ||
          (curFilter === "fix" && isFix) ||
          (curFilter === "todo" && !doneMap[id]) ||
          ch === curFilter;
        c.style.display = show ? "" : "none";
        if (show) {
          visible++;
          if (doneMap[id]) mastered++;
        }
      });
      if (metaText) {
        metaText.innerHTML = `当前显示 <strong>${visible}</strong> 道大题 · 已掌握 <strong>${mastered}</strong> / ${visible}`;
      }
    }

    cards.forEach(c => {
      const id = c.getAttribute("data-id");
      const ta = c.querySelector(".bigq-editor");
      const mbtn = c.querySelector(".master-btn");

      if (ta) {
        if (drafts[id]) ta.value = drafts[id];
        ta.addEventListener("input", () => {
          drafts[id] = ta.value;
          localStorage.setItem(BIGQ_DRAFT_KEY, JSON.stringify(drafts));
        });
      }
      if (mbtn) {
        const syncBtn = () => {
          const ok = !!doneMap[id];
          mbtn.classList.toggle("is-done", ok);
          mbtn.textContent = ok ? "✓ 已掌握" : "标记已掌握";
          c.classList.toggle("is-right", ok);
        };
        syncBtn();
        mbtn.addEventListener("click", () => {
          doneMap[id] = !doneMap[id];
          localStorage.setItem(BIGQ_DONE_KEY, JSON.stringify(doneMap));
          syncBtn();
          updateBigqView();
        });
      }
    });

    chChips.forEach(btn => {
      btn.addEventListener("click", () => {
        curFilter = btn.getAttribute("data-bigq-ch");
        chChips.forEach(b => b.classList.toggle("is-active", b === btn));
        updateBigqView();
      });
    });

    if (resetBigq) {
      resetBigq.addEventListener("click", () => {
        if (confirm("确定要清空大题草稿和掌握进度吗？")) {
          drafts = {};
          doneMap = {};
          localStorage.removeItem(BIGQ_DRAFT_KEY);
          localStorage.removeItem(BIGQ_DONE_KEY);
          cards.forEach(c => {
            const ta = c.querySelector(".bigq-editor");
            if (ta) ta.value = "";
            const mbtn = c.querySelector(".master-btn");
            if (mbtn) {
              mbtn.classList.remove("is-done");
              mbtn.textContent = "标记已掌握";
            }
            c.classList.remove("is-right");
          });
          updateBigqView();
        }
      });
    }

    updateBigqView();
  }
})();

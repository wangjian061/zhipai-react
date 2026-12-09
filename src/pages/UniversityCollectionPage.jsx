import React, { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { CodeGuide, SampleViewer } from "../components/ChsiCodeGuide.jsx";
import { getControllerScopes, getSnapshot, subscribe } from "../runtime/state.js";
import CollectionHeader from "../components/CollectionHeader.jsx";
import SegmentedControl from "../components/SegmentedControl.jsx";
import { GRADUATE_FLOW_STEPS, graduateHeroMode } from "../domain/collection-config.js";
import { mountGraduateRail } from "../domain/graduate-hero-rail.js";
import CollectionCardDates from "../components/CollectionCardDates.jsx";
import { CollectionIcon } from "../components/CollectionHome.jsx";
import CollectionSchoolDock from "../components/CollectionSchoolDock.jsx";
import { PrintShowroom, clearPrintReturn } from "../components/CollectionPrintShowroom.jsx";
import SharedSheet from "../components/SharedSheet.jsx";
import { SearchHeader, SearchExamples, SearchEmpty } from "../components/IndependentSearch.jsx";
import { goGraduate } from "../domain/graduate-print.js";
import { collectionHistoryState, rememberGraduateHero, returnCollectionHistory, universityPath, universityProjectPath } from "../domain/collection-history.js";
import "./graduate-pages.css";

const cap = "/assets/collection-icon-graduate.webp";
const scanLabel = "扫码 / 上传采集码";
const statusLabels = { ongoing: "进行中", not_started: "未开始", ended: "已结束" };
const scrollPositions = new Map();
const heroModes = [{ value: "flow", label: "采集流程" }, { value: "schools", label: "合作院校" }];
export function CollectionHeroModes({ value, onChange }) {
  return <div className="university-hero-modes">
    <SegmentedControl label="原型配置切换 · 正式版由后台配置" options={heroModes} value={value} onChange={onChange} />
    <span className="university-hero-mode-note" aria-hidden="true">原型切换</span>
  </div>;
}
function universityLink(mode, params = {}) {
  return universityPath + (mode ? "&" + new URLSearchParams({ mode, ...params }) : "");
}
function SchoolCard({ school, onSelect, rail = false, duplicate = false }) {
  const status = <span className="university-status" data-status={school.status}>
    {!rail && school.demoSchedule ? "演示 · " : ""}{statusLabels[school.status]}
  </span>;
  if (rail) {
    return <button type="button" className="university-school-card university-school-feature"
      aria-hidden={duplicate || undefined} tabIndex={duplicate ? -1 : undefined}
      onMouseDown={(event) => event.preventDefault()} onClick={onSelect}>
      <span className="university-school-cover">
        <img src={school.image} alt="" />
      </span>
      <span className="university-school-identity">
        {school.crest && <img className="university-school-crest" src={school.crest} alt="" width="54" height="54" />}
      </span>
      <span className="university-school-profile">
        <strong>{school.organization}</strong>
        <span className="university-school-summary">{school.summary || "毕业生学历照片采集"}</span>
        {status}
      </span>
      <CollectionCardDates range={school.date} />
    </button>;
  }
  const year = school.name.match(/20\d{2}届/)?.[0];
  return <button type="button" className="university-school-card university-school-row" data-project-id={school.id} onClick={onSelect}>
    <img src={school.image} alt="" loading="lazy" />
    <span className="university-school-text">
      <strong>{[school.organization, year].filter(Boolean).join(" · ")}</strong>
      <span>{school.date}</span>
      {status}
    </span>
  </button>;
}
const FLOW_HOLD_MS = 4800;
const FLOW_REST_MS = 6000;

function FlowFrame({ step, active }) {
  return <article className="university-flow-frame" data-active={active ? "true" : undefined} aria-hidden={!active || undefined}>
    <div className="university-flow-art">
      <div className="university-flow-stage">
        <img src={step.image} alt={step.alt} width="1200" height="960" draggable={false} />
      </div>
    </div>
    <div className="university-flow-tip">
      <h3>
        <span className="university-flow-number">{step.id}</span>
        <span className="university-flow-title">{step.title}</span>
      </h3>
      <p>{step.description}</p>
    </div>
  </article>;
}

function FlowShowcase({ items, controls, initialIndex, paused }) {
  const count = items.length;
  const clamp = (value) => (count > 0 ? ((value % count) + count) % count : 0);
  const start = Number.isInteger(initialIndex) ? Math.max(0, Math.min(initialIndex, Math.max(0, count - 1))) : 0;
  const [active, setActive] = useState(start);
  const activeRef = useRef(start);
  const stageRef = useRef(null);
  const dragRef = useRef(null);
  const restUntilRef = useRef(0);
  const holdingRef = useRef(false);
  const hoveredRef = useRef(false);
  const focusedRef = useRef(false);

  activeRef.current = active;

  function selectStep(nextIndex, manual = true) {
    if (count < 1) return;
    if (manual) restUntilRef.current = performance.now() + FLOW_REST_MS;
    const target = clamp(nextIndex);
    activeRef.current = target;
    setActive(target);
  }

  useLayoutEffect(() => {
    controls.current = {
      get index() { return activeRef.current; },
      goTo(target) { selectStep(target, true); },
      move(delta) { selectStep(activeRef.current + delta, true); },
    };
    return () => { controls.current = null; };
  }, [controls, count]);

  useEffect(() => {
    if (count <= 1 || paused) return undefined;
    const doc = stageRef.current?.ownerDocument || document;
    const win = doc.defaultView || window;
    const motion = win.matchMedia?.("(prefers-reduced-motion: reduce)");
    let timer = 0;

    function canTick() {
      return !doc.hidden && !motion?.matches && !holdingRef.current && !hoveredRef.current && !focusedRef.current;
    }
    function arm() {
      win.clearTimeout(timer);
      if (!canTick()) return;
      const wait = Math.max(FLOW_HOLD_MS, restUntilRef.current - win.performance.now());
      timer = win.setTimeout(() => {
        if (!canTick()) return;
        const next = (activeRef.current + 1) % count;
        activeRef.current = next;
        setActive(next);
        arm();
      }, wait);
    }
    const onVisibility = () => {
      if (doc.hidden) win.clearTimeout(timer);
      else arm();
    };
    const onMotion = () => arm();
    const onUser = () => {
      restUntilRef.current = win.performance.now() + FLOW_REST_MS;
      arm();
    };
    const node = stageRef.current;
    arm();
    doc.addEventListener("visibilitychange", onVisibility);
    motion?.addEventListener?.("change", onMotion);
    node?.addEventListener("pointerup", onUser, { passive: true });
    node?.addEventListener("touchend", onUser, { passive: true });
    return () => {
      win.clearTimeout(timer);
      doc.removeEventListener("visibilitychange", onVisibility);
      motion?.removeEventListener?.("change", onMotion);
      node?.removeEventListener("pointerup", onUser);
      node?.removeEventListener("touchend", onUser);
    };
  }, [count, paused, active]);

  function onPointerDown(event) {
    if (event.button !== undefined && event.button !== 0) return;
    holdingRef.current = true;
    dragRef.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
  }
  function onPointerEnd(event) {
    holdingRef.current = false;
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag || (drag.id !== undefined && event.pointerId !== drag.id)) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (Math.abs(dx) >= 36 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      selectStep(activeRef.current + (dx < 0 ? 1 : -1), true);
    }
  }
  function onKeyDown(event) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    selectStep(activeRef.current + (event.key === "ArrowRight" ? 1 : -1), true);
  }

  return <section ref={stageRef} className="university-flow-showcase" aria-label="采集流程" tabIndex={0}
    onKeyDown={onKeyDown}
    onPointerEnter={(event) => { if (event.pointerType === "mouse") hoveredRef.current = true; }}
    onPointerLeave={() => { hoveredRef.current = false; holdingRef.current = false; }}
    onFocus={() => { focusedRef.current = true; }}
    onBlur={(event) => { if (!stageRef.current?.contains(event.relatedTarget)) focusedRef.current = false; }}>
    <header className="university-flow-head">
      <span className="university-flow-heading-group">
        <svg className="university-flow-icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <rect x="2" y="2.5" width="12" height="11" rx="2.5" stroke="currentColor" strokeWidth="1.5" />
          <path d="M5 6.2h6M5 9.6h3.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
        <span className="university-flow-label">采集流程</span>
      </span>
      <span className="university-flow-count" aria-live="polite" aria-label={`第 ${active + 1} 步，共 ${count} 步`}>
        <strong>{active + 1}</strong>/{count}
      </span>
    </header>
    <div className="university-flow-viewport"
      onPointerDown={onPointerDown} onPointerUp={onPointerEnd} onPointerCancel={() => { holdingRef.current = false; dragRef.current = null; }}>
      {items.map((item, index) => <FlowFrame key={item.id} step={item} active={index === active} />)}
    </div>
    {count > 1 && <div className="university-flow-progress" role="group" aria-label="步骤切换">
      {items.map((item, index) => (
        <button key={item.id} type="button" className="university-flow-dot"
          aria-current={index === active ? "step" : undefined}
          aria-label={`第 ${index + 1} 步：${item.title}`}
          onClick={() => selectStep(index, true)}>
          <span aria-hidden="true" />
        </button>
      ))}
    </div>}
  </section>;
}

export function GraduateHeroRail({ items, mode, controls, initialIndex, afterSwitch, onSelect, paused }) {
  if (mode === "flow") {
    return <FlowShowcase items={items} controls={controls} initialIndex={initialIndex} paused={paused} />;
  }
  return <SchoolHeroRail items={items} controls={controls} initialIndex={initialIndex} afterSwitch={afterSwitch}
    onSelect={onSelect} paused={paused} />;
}

function SchoolHeroRail({ items, controls, initialIndex, afterSwitch, onSelect, paused }) {
  const rail = useRef(null);
  const count = items.length;
  const middleStart = count > 1 ? count : 0;
  const track = count > 1 ? [...items, ...items, ...items] : items;
  useLayoutEffect(() => {
    const controller = mountGraduateRail(rail.current, { count, initialIndex, afterSwitch });
    controls.current = controller;
    return () => {
      controller.destroy();
      controls.current = null;
    };
  }, [count, controls, initialIndex, afterSwitch]);

  useLayoutEffect(() => { controls.current?.setPaused(paused); }, [controls, paused, count]);

  function selectSchool(event, school, index) {
    if (event.detail !== 0 && controls.current?.centerSide(index)) return;
    onSelect(school.id);
  }
  return <div className="university-rail-wrap">
    <section ref={rail} className="university-rail" aria-label="正在采集中院校" data-mode-switch={afterSwitch || undefined}>
      {track.map((item, index) => {
        const duplicate = index < middleStart || index >= middleStart + count;
        return <div className="university-rail-item" key={Math.floor(index / count) + ":" + item.id}
          aria-hidden={duplicate || undefined}>
          <SchoolCard rail school={item} duplicate={duplicate} onSelect={event => selectSchool(event, item, index)} />
        </div>;
      })}
    </section>
  </div>;
}
export default function UniversityCollectionPage({ route }) {
  useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const flow = getControllerScopes().collectionFlow;
  const schools = (flow?.projects || []).filter((school) => school.type === "graduate");
  const activeSchools = flow?.entryEnabled("graduate") ? schools.filter((school) => school.status === "ongoing") : [];
  const params = new URLSearchParams(route.split("?")[1]);
  const mode = params.get("mode") || "";
  const query = params.get("q") || "";
  const matches = schools.filter((item) => item.organization.includes(query));
  const [term, setTerm] = useState(query);
  const [layer, setLayer] = useState(null);
  const [heroPreview] = useState(() => globalThis.history?.state?.graduateHero);
  const heroMode = graduateHeroMode(flow?.config);
  const heroItems = heroMode === "flow" ? GRADUATE_FLOW_STEPS : activeSchools;
  const heroInitialIndex = heroPreview?.mode === heroMode ? heroPreview.index : undefined;
  const railControls = useRef(null);
  const modalOpen = !!layer || flow?.panel === "email";
  const scroll = useRef(null);
  const search = useRef(null);
  const focus = useRef(null);
  const guideFromPointer = useRef(false);
  const sampleTrigger = useRef(null);
  const printEntry = useRef(null);
  useLayoutEffect(() => {
    const node = scroll.current;
    node.scrollTop = scrollPositions.get(route) || 0;
    setTerm(query);
    const sourceId = history.state?.universitySearchFocus;
    if (sourceId && (mode === "search" || mode === "all")) {
      const source = [...node.querySelectorAll("[data-project-id]")].find(row => row.dataset.projectId === sourceId);
      source?.focus({ preventScroll: true });
    }
    const returningToPrint = !mode && history.state?.universityPrintPanel;
    setLayer(returningToPrint ? "print" : null);
    return () => { scrollPositions.set(route, node.scrollTop); };
  }, [route, query, mode]);
  useEffect(() => {
    if (mode === "search" && !query && !history.state?.universitySearchFocus) search.current?.focus();
  }, [mode, query]);
  function overlay(next, event) {
    focus.current = event.currentTarget;
    if (next === "help") guideFromPointer.current = event.detail > 0;
    setLayer(next);
  }
  function openSample(event) {
    sampleTrigger.current = event.currentTarget;
    setLayer("sample");
  }
  function closeSample() {
    const trigger = sampleTrigger.current;
    setLayer("help");
    requestAnimationFrame(() => {
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    });
  }
  function closePrint() {
    clearPrintReturn();
    setLayer(null);
  }
  function rememberHero(index = railControls.current?.index || 0) {
    rememberGraduateHero(heroMode, index);
  }
  function openSchool(id) {
    if (!mode) rememberHero(activeSchools.findIndex(school => school.id === id));
    if (mode === "search" || mode === "all") {
      history.replaceState({ ...history.state, universitySearchFocus: id }, "", location.href);
    }
    const path = universityProjectPath(id, route);
    goGraduate(path, false, collectionHistoryState(path));
  }
  function back() {
    if (mode) goGraduate(universityPath);
    else if (!returnCollectionHistory("category")) goGraduate("/?page=home", true);
  }
  function scan() {
    rememberHero();
    setLayer(null);
    window.dispatchEvent(new CustomEvent("zhipai-scan-open", {
      detail: { intent: "collectionIdentity", returnTo: route },
    }));
    goGraduate("/?page=scan", false, collectionHistoryState("/?page=scan"));
  }
  function openRecords() {
    rememberHero();
    const path = "/?page=collection&view=records&category=graduate&from=university";
    goGraduate(path, false, collectionHistoryState(path));
  }
  const title = mode === "search" ? "院校搜索" : mode === "all" ? "全部院校" : "毕业生图像采集";
  const records = flow?.categoryRecordSummary;
  const searchMode = mode === "search" || mode === "all";
  function submitSearch(value) {
    const keyword = value.trim();
    setTerm(keyword);
    const path = universityLink(mode, keyword ? { q: keyword } : {});
    if (keyword === query) scroll.current.scrollTop = 0;
    else {
      scrollPositions.delete(path);
      goGraduate(path, true);
    }
    search.current?.blur();
  }
  return <>
    <section className={`page collection-page university-page${mode ? "" : " university-page--landing collection-category-canvas"}`}
      aria-label={title} inert={modalOpen}>
      {searchMode ? (
        <SearchHeader title={title} backLabel="返回毕业生采集" inputRef={search} onBack={back}
          placeholder="输入院校名称" value={term} onChange={setTerm}
          onClear={() => { setTerm(""); if (query) goGraduate(universityLink(mode), true); }} onSearch={submitSearch} />
      ) : <CollectionHeader title={title} onBack={back} compact iconOnlySupport={!mode} image={mode ? cap : undefined} support={!mode && flow} />}
      <div ref={scroll} className={searchMode ? "university-scroll collection-project-search-content" : mode ? "university-scroll" : "university-stage"}>
        {!mode && <>
          {heroItems.length ? <GraduateHeroRail key={heroMode} mode={heroMode} items={heroItems} controls={railControls}
            initialIndex={heroInitialIndex} onSelect={openSchool} paused={modalOpen} />
            : <p className="university-school-empty">当前暂无正在采集的院校。</p>}
          <section className="university-intake university-intake--compact" aria-label="识别学信图像采集码">
            <p>自动识别学籍，获取采集资格</p>
            <button type="button" className="primary-button university-scan-button" onClick={scan}>
              <CollectionIcon name="scan" />{scanLabel}
            </button>
          </section>
        </>}
        {searchMode && (mode === "search" && !query ? (
          <SearchExamples title="常见示例院校"
            examples={[...new Set(schools.map(item => item.organization))].slice(0, 3)}
            hint="点击示例可直接搜索，也可输入院校名称。" onSelect={submitSearch} />
        ) : <>
          {matches.length > 0 && <div className="collection-project-search-heading">
            <h2>{query ? "搜索结果" : "院校列表"}</h2><span>{matches.length} 所院校</span>
          </div>}
          {matches.length ? matches.map((item) => <SchoolCard key={item.id} school={item} onSelect={() => openSchool(item.id)} />) :
            <SearchEmpty title="未找到相关院校" hint="请检查名称，或换个关键词试试"
              onEdit={() => { search.current?.focus(); search.current?.select(); }} />}
        </>)}
      </div>
      {!mode && <CollectionSchoolDock records={records} printEntry={printEntry}
        guideExpanded={layer === "help" || layer === "sample"} printExpanded={layer === "print"}
        onGuide={event => overlay("help", event)} onPrint={() => { rememberHero(); setLayer("print"); }}
        onRecords={openRecords} />}
    </section>
    {(layer === "help" || layer === "sample") && <SharedSheet opened id="university-help"
      title="3 步获取图像采集码" onClose={() => setLayer(null)}
      className="university-sheet university-guide-sheet" returnFocusRef={focus} suspended={layer === "sample"}
      focusDialogOnOpen={guideFromPointer.current}
      footer={<button type="button" className="primary-button" onClick={scan}>已有采集码，去扫码 / 上传</button>}>
      <CodeGuide onOpenSample={openSample} />
    </SharedSheet>}
    {layer === "sample" && <SampleViewer onClose={closeSample} />}
    {layer === "print" && <PrintShowroom initialProduct={history.state?.universityPrintPanel}
      onClose={closePrint} returnFocusRef={printEntry} />}
  </>;
}

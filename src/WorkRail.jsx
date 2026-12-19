import React, { useState, useEffect } from "react";
import { Icon } from "./common";
import { IChat, ISidebar, ILayers } from "./icons";
import "./workrail.css";
export function WorkRail({ m, data }) {
  const [mini, setMini] = useState(
    () => localStorage.getItem("work-rail") === "1",
  );
  const [open, setOpen] = useState(false);
  const hub = location.hostname.endsWith(".citygenius.top")
    ? "https://hub.citygenius.top"
    : location.origin;
  const chat = "/studio?agent=" + m.orderNo;
  useEffect(() => {
    const hot = (e) => {
      if (e.key === "Escape") setOpen(false);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        if (innerWidth < 800) setOpen((v) => !v);
        else setMini((v) => !v);
      }
    };
    addEventListener("keydown", hot);
    return () => removeEventListener("keydown", hot);
  }, []);
  useEffect(() => {
    localStorage.setItem("work-rail", mini ? "1" : "0");
  }, [mini]);
  return (
    <>
      <button
        className="work-open"
        aria-label="打开工作台导航"
        onClick={() => setOpen(true)}
      >
        <ISidebar size={17} />
      </button>
      {open && (
        <button
          className="work-shade"
          aria-label="关闭导航"
          onClick={() => setOpen(false)}
        />
      )}
      <nav
        className={"work-rail" + (mini ? " mini" : "") + (open ? " shown" : "")}
        aria-label="工作台导航"
      >
        <button
          onClick={() => (innerWidth < 800 ? setOpen(false) : setMini(!mini))}
          aria-label="切换侧栏"
          title="切换侧栏 ⌘B"
        >
          <ISidebar size={16} />
          <span>工作台</span>
        </button>
        <a href={chat} title="返回对话" aria-label="返回对话">
          <IChat size={16} />
          <span>返回对话</span>
        </a>
        <a href={hub + "/#list"} title="全部应用" aria-label="全部应用">
          <ILayers size={16} />
          <span>全部应用</span>
        </a>
        <hr />
        {["30", "31", "house", "33", "34"].map((id) => {
          const item =
            id === "house"
              ? data.tools.find((t) => t.id === id)
              : data.agents.find((t) => t.orderNo === id);
          if (!item) return null;
          const link =
            id === "house"
              ? "/tool?id=house&lang=zh"
              : id === "34"
                ? "/tool?id=cafe"
                : "/deliverable?agent=" + id;
          return (
            <a
              key={id}
              href={hub + link}
              aria-label={item.name}
              title={item.name}
              aria-current={id === m.orderNo ? "page" : undefined}
              onClick={
                id === m.orderNo
                  ? (e) => {
                      e.preventDefault();
                      setOpen(false);
                    }
                  : undefined
              }
            >
              <Icon m={item} size={17} />
              <span>{item.name}</span>
            </a>
          );
        })}
      </nav>
    </>
  );
}

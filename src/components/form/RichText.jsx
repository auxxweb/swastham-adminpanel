import { useEffect, useRef } from "react";
import Icon from "../Icon.jsx";

/**
 * A small, safe rich-text editor. It only offers formatting the website shows
 * (bold, italic, underline, sub-headings, lists, quotes, links); the server
 * removes anything else, and pasted text is inserted as plain text.
 */
const TOOLS = [
  { cmd: "bold", icon: "bold", label: "Bold" },
  { cmd: "italic", icon: "italic", label: "Italic" },
  { cmd: "underline", icon: "underline", label: "Underline" },
  { cmd: "formatBlock", arg: "h3", icon: "heading", label: "Sub-heading" },
  { cmd: "insertUnorderedList", icon: "list", label: "Bullet list" },
  { cmd: "insertOrderedList", icon: "olist", label: "Numbered list" },
  { cmd: "formatBlock", arg: "blockquote", icon: "quote", label: "Quote" },
  { cmd: "link", icon: "link", label: "Link" },
  { cmd: "clear", icon: "clear", label: "Clear formatting" },
];

export default function RichText({ id, value, onChange, invalid, describedBy }) {
  const ref = useRef(null);
  const last = useRef(null);

  // Only write into the editor when the value changed from outside (keeps the cursor in place).
  useEffect(() => {
    const el = ref.current;
    if (el && value !== last.current && el.innerHTML !== (value || "")) {
      el.innerHTML = value || "";
      last.current = value;
    }
  }, [value]);

  const emit = () => {
    const html = ref.current.innerHTML === "<br>" ? "" : ref.current.innerHTML;
    last.current = html;
    onChange(html);
  };

  const run = (t) => {
    ref.current.focus();
    if (t.cmd === "link") {
      const url = window.prompt("Link address (a page like /contact/ or a full address like https://…)");
      if (!url) return;
      if (!/^(\/(?!\/)|https?:\/\/|mailto:|tel:)/i.test(url.trim())) {
        window.alert("Please use a website page starting with / or a full address starting with https://");
        return;
      }
      document.execCommand("createLink", false, url.trim());
    } else if (t.cmd === "clear") {
      document.execCommand("removeFormat");
      document.execCommand("formatBlock", false, "p");
    } else if (t.cmd === "formatBlock") {
      const cur = document.queryCommandValue("formatBlock").toLowerCase();
      document.execCommand("formatBlock", false, cur === t.arg ? "p" : t.arg);
    } else document.execCommand(t.cmd);
    emit();
  };

  return (
    <div className={`rte ${invalid ? "is-invalid" : ""}`}>
      <div className="rte__bar" role="toolbar" aria-label="Text formatting">
        {TOOLS.map((t) => (
          <button key={t.label} type="button" className="rte__btn" title={t.label} aria-label={t.label} onMouseDown={(e) => e.preventDefault()} onClick={() => run(t)}>
            <Icon name={t.icon} size={16} />
          </button>
        ))}
      </div>
      <div
        id={id}
        ref={ref}
        className="rte__area prose"
        contentEditable
        role="textbox"
        aria-multiline="true"
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        suppressContentEditableWarning
        onInput={emit}
        onBlur={emit}
        onPaste={(e) => {
          e.preventDefault();
          const text = e.clipboardData.getData("text/plain");
          document.execCommand("insertText", false, text);
        }}
      />
    </div>
  );
}

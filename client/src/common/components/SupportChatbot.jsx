import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FaComments, FaPaperPlane, FaTimes } from "react-icons/fa";
import { API_BASE_URL } from "../../config/env";

const PUBLIC_GUIDES = [
  {
    question: "How do I contact the hospital?",
    answer: "Call 0721 721109 or email info@ncrh.laikipia.go.ke. The hospital is on Nyahururu-Nakuru Highway, Nyahururu.",
    link: { to: "/contact", label: "Contact and directions" },
    keywords: ["contact", "phone", "call", "email", "location", "address", "where", "directions"],
  },
  {
    question: "How do I book an appointment?",
    answer: "Submit an appointment request through the hospital website. The team can follow up using the contact details you provide in the booking form.",
    link: { to: "/appointment", label: "Book an appointment" },
    keywords: ["appointment", "book", "booking", "doctor", "clinic"],
  },
  {
    question: "Where can I find hospital services?",
    answer: "The services directory lists the departments and services published by the hospital.",
    link: { to: "/services", label: "Browse hospital services" },
    keywords: ["service", "services", "treatment", "department", "care"],
  },
  {
    question: "How do I request ambulance service?",
    answer: "Use the ambulance services page to view the listed options and submit a request.",
    link: { to: "/ambulance-services", label: "Ambulance services" },
    keywords: ["ambulance", "emergency transport", "transport", "dispatch"],
  },
  {
    question: "How do I send feedback or report an issue?",
    answer: "Use the feedback form to send feedback or describe an issue to the hospital team.",
    link: { to: "/feedback", label: "Send feedback" },
    keywords: ["feedback", "issue", "complaint", "suggestion", "problem", "report"],
  },
];

const PUBLIC_RESEARCH_GUIDES = [
  {
    question: "What is the research portal?",
    answer: "The NCRH Research Ethics Portal provides a structured process for submitting research proposals for scientific and ethics review. It supports proposals, amendments, annual continuing reviews, and study closure requests.",
    link: { to: "/research", label: "Open the research portal" },
    keywords: ["research", "portal", "ethics", "proposal", "study", "review"],
  },
  {
    question: "How do I submit a research proposal?",
    answer: "Create a researcher account, complete the research proposal form, and upload the protocol. Researchers should obtain the applicable NACOSTI licence. The public portal describes a one-time M-Pesa submission fee; check the portal for current instructions.",
    link: { to: "/research", label: "Research portal and registration" },
    keywords: ["research", "submit", "proposal", "register", "account", "protocol", "mpesa", "fee", "payment"],
  },
  {
    question: "How are research proposals reviewed?",
    answer: "The public portal says proposals are evaluated by at least two independent reviewers before a final committee decision. Research protocols and reviewer records are confidential and are not included in this assistant.",
    link: { to: "/research", label: "Research review information" },
    keywords: ["research", "review", "reviewers", "committee", "approval", "confidential", "seru"],
  },
];

const STOP_WORDS = new Set(["a", "an", "and", "are", "can", "do", "for", "how", "i", "in", "is", "it", "me", "of", "on", "the", "to", "we", "what", "where", "which", "who", "with", "you"]);

function terms(value) {
  return String(value || "").toLowerCase().match(/[a-z0-9]+/g)?.filter((word) => word.length > 1 && !STOP_WORDS.has(word)) || [];
}

function scoreQuestion(question, item) {
  const queryTerms = terms(question);
  if (!queryTerms.length) return 0;
  const searchable = new Set(terms(`${item.question} ${item.answer} ${item.keywords?.join(" ") || ""} ${item.content || ""}`));
  const overlap = queryTerms.filter((word) => searchable.has(word)).length;
  return overlap / Math.sqrt(queryTerms.length);
}

function fetchPublicCatalogue(path) {
  return fetch(`${API_BASE_URL}${path}`, {
    credentials: "omit",
    headers: { Accept: "application/json" },
  }).then((response) => {
    if (!response.ok) throw new Error(`Public information request failed: ${response.status}`);
    return response.json();
  });
}

function MessageText({ message }) {
  return (
    <>
      <p>{message.text}</p>
      {message.link && <Link className="support-chat-link" to={message.link.to}>{message.link.label}</Link>}
    </>
  );
}

export default function SupportChatbot() {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState("");
  const [publicRecords, setPublicRecords] = useState([]);
  const [indexUpdatedAt, setIndexUpdatedAt] = useState(null);
  const [messages, setMessages] = useState([
    { id: "welcome", sender: "bot", text: "Hello! I can look up public information from this hospital website, including services, ambulance options, and research portal information. Your question is searched on this device and is not sent to the hospital. Please do not enter personal or medical information." },
  ]);

  useEffect(() => {
    if (!isOpen) return undefined;
    let active = true;
    const refreshPublicIndex = () => {
      Promise.allSettled([
        fetchPublicCatalogue("/public-information"),
      ]).then((results) => {
        if (!active) return;
        const [indexResult] = results;
        if (indexResult.status === "fulfilled" && Array.isArray(indexResult.value?.records)) {
          setPublicRecords(indexResult.value.records.map((record) => ({
            ...record,
            answer: record.content,
            link: {
              to: record.path,
              label: record.type === "ambulance-service"
                ? "Ambulance service information"
                : record.type === "research-information"
                  ? "Open the research portal"
                  : "Open the services directory",
            },
          })));
          setIndexUpdatedAt(indexResult.value.crawledAt || null);
        }
      });
    };
    refreshPublicIndex();
    const intervalId = window.setInterval(refreshPublicIndex, 60_000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [isOpen]);

  const askQuestion = (question) => {
    const normalized = question.trim();
    if (!normalized) return;
    const allRecords = [...PUBLIC_GUIDES, ...PUBLIC_RESEARCH_GUIDES, ...publicRecords];
    const best = allRecords
      .map((record) => ({ record, score: scoreQuestion(normalized, record) }))
      .sort((a, b) => b.score - a.score)[0];
    const match = best?.score >= 0.35 ? best.record : null;
    const userMessage = { id: `${Date.now()}-user`, sender: "user", text: normalized };
    const reply = match
      ? { id: `${Date.now()}-bot`, sender: "bot", text: match.answer, link: match.link }
      : {
          id: `${Date.now()}-bot`,
          sender: "bot",
          text: "I couldn’t find that in the public information available on this website. For help, contact the hospital directly.",
          link: { to: "/contact", label: "Contact the hospital" },
        };
    setMessages((current) => [...current, userMessage, reply]);
    setInput("");
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    askQuestion(input);
  };

  return (
    <div className="support-chat">
      {isOpen && (
        <section className="support-chat-panel" aria-label="Public information assistant">
          <header className="support-chat-header">
            <div>
              <h2>Hospital information</h2>
              <p>{indexUpdatedAt ? `Public site index updated ${new Date(indexUpdatedAt).toLocaleTimeString()}` : "Searching public hospital information"}</p>
            </div>
            <button type="button" className="support-chat-close" onClick={() => setIsOpen(false)} aria-label="Close support chat">
              <FaTimes aria-hidden="true" />
            </button>
          </header>

          <div className="support-chat-messages" aria-live="polite" aria-relevant="additions">
            {messages.map((message) => (
              <div key={message.id} className={`support-chat-message is-${message.sender}`}>
                <MessageText message={message} />
              </div>
            ))}
          </div>

          <div className="support-chat-questions" aria-label="Common questions">
            {[...PUBLIC_GUIDES, ...PUBLIC_RESEARCH_GUIDES].map((guide) => (
              <button key={guide.question} type="button" onClick={() => askQuestion(guide.question)}>
                {guide.question}
              </button>
            ))}
          </div>

          <form className="support-chat-form" onSubmit={handleSubmit}>
            <label className="sr-only" htmlFor="support-chat-input">Ask a question about public hospital information</label>
            <input
              id="support-chat-input"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Ask about public information..."
              autoComplete="off"
              maxLength={500}
            />
            <button type="submit" aria-label="Send question" disabled={!input.trim()}>
              <FaPaperPlane aria-hidden="true" />
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        className="support-chat-trigger floating-tooltip"
        onClick={() => setIsOpen((open) => !open)}
        aria-expanded={isOpen}
        aria-label={isOpen ? "Close customer support chat" : "Open customer support chat"}
        data-tooltip={isOpen ? "Close support chat" : "Customer support"}
      >
        {isOpen ? <FaTimes aria-hidden="true" /> : <FaComments aria-hidden="true" />}
      </button>
    </div>
  );
}

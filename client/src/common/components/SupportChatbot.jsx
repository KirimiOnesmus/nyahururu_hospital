import { useState } from "react";
import { Link } from "react-router-dom";
import { FaComments, FaPaperPlane, FaTimes } from "react-icons/fa";

const FAQS = [
  {
    question: "How do I contact the hospital?",
    answer: "Call 0721 721109 or email info@ncrh.laikipia.go.ke. The Contact page has the full details.",
    link: { to: "/contact", label: "Open contact page" },
    keywords: ["contact", "phone", "call", "email", "location", "address", "where"],
  },
  {
    question: "How do I book an appointment?",
    answer: "You can submit an appointment request through the hospital website.",
    link: { to: "/appointment", label: "Book an appointment" },
    keywords: ["appointment", "book", "booking", "doctor", "clinic"],
  },
  {
    question: "Where can I find hospital services?",
    answer: "Browse the Services page to see the services listed on the website.",
    link: { to: "/services", label: "View services" },
    keywords: ["service", "services", "treatment", "department", "care"],
  },
  {
    question: "How do I send feedback or report an issue?",
    answer: "Use the feedback form to send the hospital your feedback or describe an issue.",
    link: { to: "/feedback", label: "Send feedback" },
    keywords: ["feedback", "issue", "complaint", "suggestion", "problem", "report"],
  },
];

function MessageText({ message }) {
  return (
    <>
      <p>{message.text}</p>
      {message.link && (
        <Link className="support-chat-link" to={message.link.to}>
          {message.link.label}
        </Link>
      )}
    </>
  );
}

export default function SupportChatbot() {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState([
    { id: "welcome", sender: "bot", text: "Hello! I can help with common questions about Nyahururu County Referral Hospital. Choose a question below or type a few keywords." },
  ]);

  const askQuestion = (question) => {
    const normalized = question.toLowerCase();
    const faq = FAQS.find((item) =>
      item.question === question || item.keywords.some((keyword) => normalized.includes(keyword)),
    );
    const userMessage = { id: `${Date.now()}-user`, sender: "user", text: question };
    const reply = faq
      ? { id: `${Date.now()}-bot`, sender: "bot", text: faq.answer, link: faq.link }
      : {
          id: `${Date.now()}-bot`,
          sender: "bot",
          text: "I don’t have an answer for that yet. Please send your question to the hospital team.",
          link: { to: "/feedback", label: "Contact us through feedback" },
        };
    setMessages((current) => [...current, userMessage, reply]);
    setInput("");
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const question = input.trim();
    if (question) askQuestion(question);
  };

  return (
    <div className="support-chat">
      {isOpen && (
        <section className="support-chat-panel" aria-label="Customer support chat">
          <header className="support-chat-header">
            <div>
              <h2>Hospital support</h2>
              <p>Quick answers to common questions</p>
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
            {FAQS.map((faq) => (
              <button key={faq.question} type="button" onClick={() => askQuestion(faq.question)}>
                {faq.question}
              </button>
            ))}
          </div>

          <form className="support-chat-form" onSubmit={handleSubmit}>
            <label className="sr-only" htmlFor="support-chat-input">Ask a question</label>
            <input
              id="support-chat-input"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Type a question..."
              autoComplete="off"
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

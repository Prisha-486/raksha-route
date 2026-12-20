
import React, { useState } from "react";

export default function App() {
  const [language, setLanguage] = useState("en");

  const content = {
    en: {
      subtitle: "Emergency care navigation",
      heading: "Every minute matters.",
      description:
        "Find nearby emergency care during a road accident.",
      location: "Find nearby hospitals",
      note: "Information only. Follow the 112 operator.",
      demo: "DEMO MODE",
    },
    ta: {
      subtitle: "அவசர சிகிச்சை வழிகாட்டி",
      heading: "ஒவ்வொரு நிமிடமும் முக்கியம்.",
      description:
        "சாலை விபத்தின் போது அருகிலுள்ள அவசர சிகிச்சையைக் கண்டறியுங்கள்.",
      location: "அருகிலுள்ள மருத்துவமனைகளைக் கண்டறியவும்",
      note: "தகவலுக்காக மட்டுமே. 112 операторின் வழிமுறைகளைப் பின்பற்றவும்.",
      demo: "செயல்விளக்க முறை",
    },
  };

  const text = content[language];

  return (
    <main className="app">
      <header className="header">
        <div className="brand">
          <span className="brand-icon">✚</span>
          <span>RAKSHA ROUTE</span>
        </div>

        <button
          className="language-button"
          onClick={() =>
            setLanguage(language === "en" ? "ta" : "en")
          }
        >
          {language === "en" ? "தமிழ்" : "English"}
        </button>
      </header>

      <section className="hero">
        <span className="demo-label">{text.demo}</span>

        <p className="subtitle">{text.subtitle}</p>

        <h1>{text.heading}</h1>

        <p className="description">{text.description}</p>

        <a className="emergency-button" href="tel:112">
          <span>☎</span>
          CALL 112
        </a>

        <button className="location-button" disabled>
          {text.location}
        </button>

        <p className="notice">{text.note}</p>
      </section>
    </main>
  );
}

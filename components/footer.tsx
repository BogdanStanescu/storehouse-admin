import React from "react";

const PORTFOLIO_URL = "https://bogdanstanescu.com";

const Footer = () => {
  return (
    <footer className="w-full bg-white border-t absolute bottom-0">
      <div className="mx-auto py-10">
        <p className="text-center text-xs text-black">
          Crafted with{" "}
          <span role="img" aria-label="love">
            ❤️
          </span>{" "}
          by{" "}
          <a
            href={PORTFOLIO_URL}
            target="_blank"
            rel="noopener"
            className="underline font-bold text-blue-950"
          >
            Bogdan Stanescu
          </a>
        </p>
      </div>
    </footer>
  );
};

export default Footer;

import React from "react";

const Footer = () => {
  return (
    <footer className="w-full bg-white border-t absolute bottom-0">
      <div className="mx-auto py-10">
        <p className="text-center text-xs text-black">
          Crafted with ❤️ by{" "}
          <a
            href="https://www.linkedin.com/in/bogdanstanescu/"
            target="_blank"
            rel="noreferrer"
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

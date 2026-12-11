import React from "react";

type ButtonProps = React.DetailedHTMLProps<
  React.ButtonHTMLAttributes<HTMLButtonElement>,
  HTMLButtonElement
> & {
  primary?: boolean;
  secondary?: boolean;
};

const Button: React.FC<ButtonProps> = ({
  disabled,
  primary = true,
  className = "",
  secondary,
  children,
  ...props
}) => {
  const buttonClasses = [
    "inline-flex items-center justify-center whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60",
    className,
  ];
  if (primary) {
    buttonClasses.push("bg-primary text-white hover:bg-primary/90");
  } else if (secondary) {
    buttonClasses.push(
      "border border-line bg-white text-ink hover:bg-header-bg"
    );
  }

  return (
    <button disabled={disabled} {...props} className={buttonClasses.join(" ")}>
      {children}
    </button>
  );
};

export default Button;

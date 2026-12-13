import React from "react";
import Checkbox from "./Checkbox";

interface CheckboxGroupProps {
  legend: string;
  options: string[];
  selected?: string[];
  onChange: (selected: string[]) => void;
  /** Display text for a value (defaults to the value itself) */
  labelFor?: (value: string) => string;
}

export default function CheckboxGroup({
  legend,
  options,
  selected = [],
  onChange,
  labelFor,
}: CheckboxGroupProps) {
  const toggle = (value: string) => {
    onChange(
      selected.includes(value)
        ? selected.filter((v) => v !== value)
        : [...selected, value],
    );
  };

  return (
    <fieldset>
      <legend>{legend}</legend>
      {options.map((opt) => (
        <Checkbox
          key={opt}
          checked={selected.includes(opt)}
          onChange={() => toggle(opt)}
          label={labelFor ? labelFor(opt) : opt}
        />
      ))}
    </fieldset>
  );
}

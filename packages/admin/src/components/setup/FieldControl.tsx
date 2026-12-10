import { useAdmin } from "../../context.js";
import type { AdminField } from "../../manifest.js";
import { humanise } from "../../roles.js";
import type { FieldValue } from "../../wizards/values.js";
import { ListInput } from "./ListInput.js";
import { LOCALE_SUGGESTIONS, currencyCodes } from "./currencies.js";

const HEX = /^#[0-9a-fA-F]{6}$/;

/** "properties.branding_primary_colour" → "Branding primary colour". */
export function fieldLabel(field: AdminField): string {
  return humanise(field.path.split(".").pop() ?? field.path);
}

interface FieldControlProps {
  field: AdminField;
  id: string;
  value: FieldValue;
  onChange: (v: FieldValue) => void;
  error?: string;
  /** SECRET only: whether a value is stored. */
  secretSet?: boolean;
  disabled?: boolean;
}

/** One manifest field: its label, control, help and error. */
export function FieldControl({
  field,
  id,
  value,
  onChange,
  error,
  secretSet,
  disabled,
}: FieldControlProps) {
  const { t } = useAdmin();
  const label = fieldLabel(field);
  const labelId = `${id}-label`;
  const helpId = `${id}-help`;
  const errId = `${id}-err`;
  const statusId = `${id}-status`;
  const describedBy =
    [
      field.type === "SECRET" ? statusId : null,
      field.help || field.type === "SECRET" ? helpId : null,
      error ? errId : null,
    ]
      .filter(Boolean)
      .join(" ") || undefined;
  const common = {
    id,
    disabled,
    "aria-describedby": describedBy,
    "aria-invalid": error ? (true as const) : undefined,
    "aria-required": field.required || undefined,
  };
  const text = typeof value === "string" ? value : "";
  const list = Array.isArray(value) ? value : [];

  let control;
  switch (field.type) {
    case "BOOL":
      return (
        <div className="adm-field adm-field--bool">
          <div className="adm-check">
            <input
              type="checkbox"
              {...common}
              checked={value === true}
              onChange={(e) => onChange(e.target.checked)}
            />
            <label htmlFor={id} id={labelId}>
              {label}
            </label>
          </div>
          {field.help && (
            <p id={helpId} className="adm-hint">
              {field.help}
            </p>
          )}
          {error && (
            <p id={errId} className="adm-field-error">
              {error}
            </p>
          )}
        </div>
      );
    case "ORDERED_LIST":
    case "CONTACT":
      return (
        <div className="adm-field" role="group" aria-labelledby={labelId}>
          <span
            id={labelId}
            className="adm-label"
            data-required={field.required || undefined}
          >
            {label}
          </span>
          <ListInput
            label={label}
            labelId={labelId}
            value={list}
            onChange={onChange}
            options={field.options?.length ? field.options : undefined}
            reorderable={field.type === "ORDERED_LIST"}
            describedBy={describedBy}
            invalid={Boolean(error)}
          />
          {field.help && (
            <p id={helpId} className="adm-hint">
              {field.help}
            </p>
          )}
          {error && (
            <p id={errId} className="adm-field-error">
              {error}
            </p>
          )}
        </div>
      );
    case "COLOUR":
      control = (
        <div className="adm-colour">
          <input
            type="color"
            className="adm-colour__swatch"
            aria-label={t("field.picker", { label })}
            value={HEX.test(text) ? text.toLowerCase() : "#000000"}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
          />
          <input
            {...common}
            className="adm-input adm-input--mono"
            type="text"
            inputMode="text"
            autoComplete="off"
            spellCheck={false}
            placeholder="#rrggbb"
            value={text}
            onChange={(e) => onChange(e.target.value)}
          />
        </div>
      );
      break;
    case "CURRENCY":
    case "ENUM": {
      const options =
        field.type === "ENUM" ? (field.options ?? []) : currencyCodes();
      control = (
        <select
          {...common}
          className="adm-select"
          value={text}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="">{t("field.choose")}</option>
          {text && !options.includes(text) && (
            <option value={text}>{text}</option>
          )}
          {options.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      );
      break;
    }
    case "TEMPLATE_BODY":
      control = (
        <textarea
          {...common}
          className="adm-input adm-textarea"
          rows={6}
          value={text}
          onChange={(e) => onChange(e.target.value)}
        />
      );
      break;
    case "SECRET":
      control = (
        <input
          {...common}
          className="adm-input"
          type="password"
          autoComplete="new-password"
          spellCheck={false}
          value={text}
          onChange={(e) => onChange(e.target.value)}
        />
      );
      break;
    default: {
      const type =
        field.type === "EMAIL"
          ? "email"
          : field.type === "URL"
            ? "url"
            : field.type === "NUMBER"
              ? "number"
              : "text";
      control = (
        <input
          {...common}
          className="adm-input"
          type={type}
          inputMode={field.type === "NUMBER" ? "decimal" : undefined}
          list={field.type === "LOCALE" ? `${id}-locales` : undefined}
          autoComplete="off"
          spellCheck={field.type === "TEXT" ? undefined : false}
          value={text}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    }
  }

  return (
    <div className="adm-field">
      <label
        htmlFor={id}
        id={labelId}
        className="adm-label"
        data-required={field.required || undefined}
      >
        {label}
      </label>
      {field.type === "SECRET" && (
        <span
          id={statusId}
          className="adm-tag adm-secret-state"
          data-set={secretSet ? "" : undefined}
        >
          {secretSet ? t("field.secretSet") : t("field.secretUnset")}
        </span>
      )}
      {control}
      {field.type === "LOCALE" && (
        <datalist id={`${id}-locales`}>
          {LOCALE_SUGGESTIONS.map((l) => (
            <option key={l} value={l} />
          ))}
        </datalist>
      )}
      {(field.help || field.type === "SECRET") && (
        <p id={helpId} className="adm-hint">
          {field.help ?? t("field.secretHint")}
        </p>
      )}
      {error && (
        <p id={errId} className="adm-field-error">
          {error}
        </p>
      )}
    </div>
  );
}

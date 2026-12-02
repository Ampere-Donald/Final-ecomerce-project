import { useContext, useEffect, useId } from "react";
import { useLocation } from "react-router-dom";
import { useI18n } from "../context/I18nContext";
import { MetadataContext, metadataKey } from "./metadataContext.js";

export default function PageMeta({ title, description, noindex = false, image, type }) {
  const { register } = useContext(MetadataContext);
  const { pathname, search } = useLocation();
  const { lang } = useI18n();
  const id = useId();
  const key = metadataKey(pathname, search, lang);
  useEffect(() => {
    if (!title && !description && !noindex && !image && !type) return;
    return register({ id, key, title, description, noindex, image, type });
  }, [register, id, key, title, description, noindex, image, type]);
  return null;
}

"use client";

import type { PhotometricData } from "@luxsim/photometry";
import { useLocalizedText } from "@/components/AppLangProvider";
import {
  PHOTOMETRIC_QUALITY_LABEL_COPY,
  photometricColorQualityFields,
} from "@/lib/photometric-preview-fields";

export function PhotometricColorQuality({
  photo,
  className,
}: {
  photo: PhotometricData;
  className: string;
}) {
  const { tx } = useLocalizedText();
  const fields = photometricColorQualityFields(photo);
  if (fields.length === 0) return null;
  return (
    <dl className={className}>
      {fields.map((field) => (
        <div key={field.label}>
          <dt className="label">{tx(PHOTOMETRIC_QUALITY_LABEL_COPY[field.label])}</dt>
          <dd>{field.value}</dd>
        </div>
      ))}
    </dl>
  );
}

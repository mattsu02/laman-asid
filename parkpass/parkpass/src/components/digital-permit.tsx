import { useEffect, useState } from "react";
import type { MyApplication } from "@/lib/parkpass/api";
import { uiDate, useI18n } from "@/lib/parkpass/i18n";
import { todayKL } from "@/lib/parkpass/schema";
import { Plate } from "@/components/plate";

/**
 * The permit a student shows at the gate. Only rendered for accepted, paid
 * applications. The QR code opens /verify/<id>, which only staff can read.
 */
export function DigitalPermit({ row }: { row: MyApplication }) {
  const { t } = useI18n();
  const [qr, setQr] = useState<string | null>(null);
  const today = todayKL();
  const started = !row.startDate || row.startDate <= today;

  useEffect(() => {
    let cancel = false;
    const url = `${window.location.origin}/verify/${encodeURIComponent(row.id)}`;
    void import("qrcode")
      .then((QRCode) =>
        QRCode.toDataURL(url, {
          errorCorrectionLevel: "M",
          margin: 1,
          width: 320,
          color: { dark: "#1c2434", light: "#ffffff" },
        }),
      )
      .then((data) => {
        if (!cancel) setQr(data);
      })
      .catch(() => {
        if (!cancel) setQr(null);
      });
    return () => {
      cancel = true;
    };
  }, [row.id]);

  return (
    <figure className="live-permit" aria-label={t.permitTitle}>
      <div className="permit">
        <span className="permit-hole" aria-hidden="true" />
        <div className="permit-top">
          <img src="/logo.png" alt="" className="permit-logo" />
          <span className={started ? "permit-live" : "permit-draft"}>
            {started ? t.permitValid : t.permitStarts(uiDate(row.startDate, t))}
          </span>
        </div>
        <p className="permit-k">{t.plate}</p>
        <p className="permit-plate"><Plate value={row.vehiclePlate} size="lg" /></p>
        <dl>
          <div className="wide">
            <dt>{t.permitHolder}</dt>
            <dd>{row.fullName}</dd>
          </div>
          <div className="wide">
            <dt>{t.permitBay}</dt>
            <dd>{row.slotCode ? `${row.zoneName} · ${row.slotCode}` : "—"}</dd>
          </div>
          <div>
            <dt>{t.permitValidFrom}</dt>
            <dd>{uiDate(row.startDate, t)}</dd>
          </div>
          <div>
            <dt>{t.permitValidUntil}</dt>
            <dd>{uiDate(row.endDate, t)}</dd>
          </div>
          <div className="wide">
            <dt>{t.permitVehicle}</dt>
            <dd>{[row.vehicleColor, row.vehicleModel].filter(Boolean).join(" ")}</dd>
          </div>
        </dl>
        <div className="permit-qr">
          {qr ? <img src={qr} alt="" width={160} height={160} /> : <span className="permit-qr-blank" />}
        </div>
        <p className="permit-k">UiTM Kampus Dengkil</p>
      </div>
      <figcaption className="muted permit-note">{t.permitShow}</figcaption>
    </figure>
  );
}

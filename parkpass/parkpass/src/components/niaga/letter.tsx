import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { NiagaApplication } from "@/lib/niaga/api";
import {
  formatMalayDate,
  formatMalayDateRange,
  hijriJawi,
  normalizeHijriToJawi,
  todayKL,
} from "@/lib/niaga/dates";
import { daysBetween, rentalFee, type DocMode } from "@/lib/niaga/schema";

/**
 * JKTSRN's approval pack, as the old Sistem Ruang Niaga printed it: the
 * approval letter, the worker and vehicle form, and the price list. Rendered
 * as HTML and printed by the browser (Save as PDF), because the letter mixes
 * Jawi and Latin script, which the browser shapes correctly.
 */
export type LetterFields = {
  refNo: string;
  dateMasihi: string;
  dateHijri: string;
  venue: string;
  dailyRate: number;
  lotCount: number;
};

export function defaultLetterFields(app: NiagaApplication): LetterFields {
  return {
    refNo: app.letterRefNo ?? "100-UiTMSEL(JKTSRN.1/1)",
    dateMasihi: app.letterDateMasihi ?? formatMalayDate(todayKL()),
    dateHijri: normalizeHijriToJawi(app.letterDateHijri) || hijriJawi(),
    venue: app.venueText ?? defaultVenue(app),
    dailyRate: app.dailyRate || 15,
    lotCount: app.lotCount || 1,
  };
}

export function defaultVenue(app: Pick<NiagaApplication, "lot">): string {
  return app.lot
    ? `Anjung Dengkil / Lot ${app.lot.number} (Tingkat ${app.lot.floor})`
    : "Anjung Dengkil / Kampus Dengkil";
}

/**
 * The official UiTM Kampus Dengkil letterhead (LH Dengkil 7 Dekad), cut into
 * its header and footer strips. They are <img> elements, not CSS backgrounds,
 * because browsers leave backgrounds off when printing by default.
 */
function Header() {
  return (
    <img
      className="lt-lh lt-lh-head"
      src="/letterhead/dengkil-header.jpg"
      alt="Universiti Teknologi MARA, Cawangan Selangor Kampus Dengkil. Evolusi 7 Dekad."
      width={1785}
      height={290}
    />
  );
}

function Footer() {
  return (
    <img
      className="lt-lh lt-lh-foot"
      src="/letterhead/dengkil-footer.jpg"
      alt="Universiti Teknologi MARA, Cawangan Selangor Kampus Dengkil, 43800 Dengkil, Selangor. Tel (+603) 8924 5200 / 5213."
      width={1785}
      height={276}
    />
  );
}

function Sheet({ children }: { children: ReactNode }) {
  return (
    <div className="lt-sheet">
      <Header />
      {children}
      <Footer />
    </div>
  );
}

function Surat({ app, f }: { app: NiagaApplication; f: LetterFields }) {
  const days = daysBetween(app.startDate, app.endDate);
  const total = rentalFee(f.dailyRate, f.lotCount, days);
  return (
    <Sheet>
      <table className="lt-ref">
        <tbody>
          <tr>
            <td>Rujukan Kami</td>
            <td>:</td>
            <td className="lt-strong">{f.refNo}</td>
          </tr>
          <tr>
            <td>Tarikh</td>
            <td>:</td>
            <td>
              <span dir="rtl" lang="ms-Arab" className="lt-jawi">
                {f.dateHijri}
              </span>
              <br />
              {f.dateMasihi}
            </td>
          </tr>
        </tbody>
      </table>
      <div className="lt-to">
        <div className="lt-up">{app.applicantName}</div>
        <div className="lt-up">{app.businessName}</div>
        <div>{app.businessAddress}</div>
        <div>Tel : {app.phonePersonal}</div>
      </div>
      <p>Tuan/Puan,</p>
      <p className="lt-up lt-strong lt-just">
        PERMOHONAN PENYEWAAN RUANG NIAGA JANGKA MASA PENDEK DI UITM CAWANGAN SELANGOR KAMPUS DENGKIL
      </p>
      <p>Dengan segala hormatnya perkara di atas adalah dirujuk.</p>
      <p className="lt-just">
        2. Sukacita dimaklumkan bahawa Jawatankuasa Teknikal Sewa Ruang Niaga (JKTSRN) UiTM Cawangan
        Selangor Kampus Dengkil telah mempertimbangkan dan <strong>MELULUSKAN</strong> permohonan
        penyewaan ruang niaga pihak tuan/puan seperti butiran berikut:
      </p>
      <table className="lt-grid lt-details">
        <tbody>
          <tr>
            <th>Nama Syarikat</th>
            <td className="lt-up lt-strong">
              {app.businessName} ({app.businessRegNo})
            </td>
          </tr>
          <tr>
            <th>Tarikh</th>
            <td>{formatMalayDateRange(app.startDate, app.endDate)}</td>
          </tr>
          <tr>
            <th>Masa</th>
            <td>{app.operatingHours || "-"}</td>
          </tr>
          <tr>
            <th>Tempat</th>
            <td>{f.venue}</td>
          </tr>
          <tr>
            <th>Jenis Jualan</th>
            <td>{app.businessType || "-"}</td>
          </tr>
          <tr>
            <th>Kadar Sewaan</th>
            <td>
              RM {f.dailyRate.toFixed(2)} x {f.lotCount} tapak x {days} hari ={" "}
              <strong>RM {total.toFixed(2)}</strong>
            </td>
          </tr>
          <tr>
            <th>Cara Bayaran</th>
            <td>
              Bayaran boleh dibuat secara tunai di Kaunter Bendahari, Aras 1 Bangunan Pentadbiran
              atau secara pindahan terus (EFT) ke dalam akaun :
              <br />
              <strong>Nama Penerima : UNIVERSITI TEKNOLOGI MARA</strong>
              <br />
              <strong>Nama Bank : BANK ISLAM MALAYSIA BERHAD</strong>
              <br />
              <strong>No. Akaun : 12261010006588</strong>
              <br />
              <em>
                (Nota : Sila nyatakan "Sewa Ruang Niaga {app.businessName}" di ruangan "Recipient
                Reference")
              </em>
            </td>
          </tr>
        </tbody>
      </table>
      <p className="lt-just">
        3. Pemohon hendaklah mematuhi Terma &amp; Syarat sewaan yang telah dipersetujui dan sentiasa
        menjaga kebersihan serta keselamatan sepanjang penyewaan berlangsung.
      </p>
      <p>Sekian, terima kasih.</p>
      <p className="lt-up lt-strong">
        “MALAYSIA MADANI”
        <br />
        “BERKHIDMAT UNTUK NEGARA”
      </p>
      <p className="lt-sign-gap">Saya yang menjalankan amanah,</p>
      <div>
        <div className="lt-up lt-strong">MUHAMMAD ZAMIR BIN MUSTAFFA</div>
        <div>Pengerusi</div>
        <div>Jawatankuasa Teknikal Sewa Ruang Niaga (JKTSRN)</div>
        <div>UiTM Cawangan Selangor</div>
        <div>Kampus Dengkil</div>
      </div>
    </Sheet>
  );
}

function Pekerja({ app, f }: { app: NiagaApplication; f: LetterFields }) {
  const range = formatMalayDateRange(app.startDate, app.endDate);
  return (
    <Sheet>
      <div className="lt-title">BORANG MAKLUMAT KEHADIRAN PEKERJA SYARIKAT</div>
      <table className="lt-kv">
        <tbody>
          <tr>
            <th>NAMA SYARIKAT</th>
            <td>:</td>
            <td className="lt-up lt-strong">{app.businessName}</td>
          </tr>
          <tr>
            <th>NO. PENDAFTARAN</th>
            <td>:</td>
            <td>{app.businessRegNo}</td>
          </tr>
          <tr>
            <th>ALAMAT SYARIKAT</th>
            <td>:</td>
            <td>{app.businessAddress}</td>
          </tr>
          <tr>
            <th>TARIKH</th>
            <td>:</td>
            <td>{range}</td>
          </tr>
          <tr>
            <th>MASA</th>
            <td>:</td>
            <td>{app.operatingHours || "-"}</td>
          </tr>
          <tr>
            <th>TEMPAT</th>
            <td>:</td>
            <td>{f.venue}</td>
          </tr>
        </tbody>
      </table>
      <div className="lt-section">MAKLUMAT PEKERJA</div>
      <table className="lt-grid lt-list">
        <thead>
          <tr>
            <th className="w-bil">BIL</th>
            <th>NAMA PENUH</th>
            <th>NO. KAD PENGENALAN</th>
            <th>NOMBOR TELEFON</th>
            <th>SIJIL TYPHOID</th>
          </tr>
        </thead>
        <tbody>
          {app.workers.length === 0 ? (
            <tr>
              <td colSpan={5} className="lt-c lt-none">
                Tiada rekod pekerja
              </td>
            </tr>
          ) : (
            app.workers.map((w, i) => (
              <tr key={i}>
                <td className="lt-c">{i + 1}.</td>
                <td>{w.name}</td>
                <td className="lt-c">{w.ic}</td>
                <td className="lt-c">{w.phone}</td>
                <td className="lt-c">{w.typhoidPath ? "Ada" : "-"}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
      <div className="lt-section">MAKLUMAT KENDERAAN</div>
      <table className="lt-grid lt-list">
        <thead>
          <tr>
            <th className="w-bil">BIL</th>
            <th>NOMBOR PLATE</th>
            <th>JENIS / MODEL</th>
            <th>NAMA PEMANDU &amp; NO. IC</th>
            <th>NOMBOR TELEFON</th>
            <th>TEMPOH</th>
          </tr>
        </thead>
        <tbody>
          {app.vehicles.length === 0 ? (
            <tr>
              <td colSpan={6} className="lt-c lt-none">
                Tiada rekod kenderaan
              </td>
            </tr>
          ) : (
            app.vehicles.map((v, i) => (
              <tr key={i}>
                <td className="lt-c">{i + 1}.</td>
                <td className="lt-c lt-strong">{v.plate}</td>
                <td className="lt-c">{v.model}</td>
                <td>
                  {v.driverName}
                  <br />
                  <small>{v.driverIc}</small>
                </td>
                <td className="lt-c">{v.phone}</td>
                <td className="lt-c">{range}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </Sheet>
  );
}

function Jualan({ app, f }: { app: NiagaApplication; f: LetterFields }) {
  const rows = Math.max(12, app.salesItems.length);
  return (
    <Sheet>
      <div className="lt-title">SENARAI JUALAN DAN HARGA JUALAN</div>
      <table className="lt-grid lt-list">
        <thead>
          <tr>
            <th className="w-bil">BIL.</th>
            <th>SENARAI JUALAN</th>
            <th>BERAT (GRAM) / KUANTITI</th>
            <th>HARGA JUALAN (RM)</th>
            <th>CATATAN</th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }, (_, i) => {
            const item = app.salesItems[i];
            return (
              <tr key={i} className="lt-row">
                <td className="lt-c">{i + 1}</td>
                <td>{item?.item ?? ""}</td>
                <td className="lt-c">{item?.quantity ?? ""}</td>
                <td className="lt-c">{item?.price ?? ""}</td>
                <td>{item?.notes ?? ""}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <table className="lt-signs">
        <tbody>
          <tr>
            <th>TANDATANGAN PEMOHON</th>
            <td>:</td>
            <td className="lt-dots" />
          </tr>
          <tr>
            <th>NAMA PEMOHON</th>
            <td>:</td>
            <td className="lt-dots lt-strong">{app.applicantName}</td>
          </tr>
          <tr>
            <th>COP SYARIKAT</th>
            <td>:</td>
            <td className="lt-dots lt-strong">
              {app.businessName} ({app.businessRegNo})
            </td>
          </tr>
          <tr>
            <th>TARIKH</th>
            <td>:</td>
            <td className="lt-dots">{f.dateMasihi}</td>
          </tr>
        </tbody>
      </table>
    </Sheet>
  );
}

export function LetterDoc({
  app,
  fields,
  mode,
}: {
  app: NiagaApplication;
  fields: LetterFields;
  mode: DocMode;
}) {
  return (
    <div className="lt-doc" lang="ms">
      {mode === "surat" || mode === "pakej" ? <Surat app={app} f={fields} /> : null}
      {mode === "pekerja" || mode === "pakej" ? <Pekerja app={app} f={fields} /> : null}
      {mode === "jualan" || mode === "pakej" ? <Jualan app={app} f={fields} /> : null}
    </div>
  );
}

/**
 * Puts the document in a print-only layer and opens the print dialog. Only
 * this layer prints; the page itself is hidden on paper.
 */
export function usePrintLetter() {
  const [job, setJob] = useState<{
    app: NiagaApplication;
    fields: LetterFields;
    mode: DocMode;
  } | null>(null);

  useEffect(() => {
    if (!job) return;
    const done = () => setJob(null);
    window.addEventListener("afterprint", done);
    let cancelled = false;
    // Wait for the letterhead images, or the first print comes out without them.
    const timer = window.setTimeout(() => {
      const images = Array.from(document.querySelectorAll<HTMLImageElement>("#niaga-print img"));
      void Promise.all(images.map((img) => img.decode().catch(() => undefined))).then(() => {
        if (!cancelled) window.print();
      });
    }, 60);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener("afterprint", done);
    };
  }, [job]);

  const layer =
    job && typeof document !== "undefined"
      ? createPortal(
          <div className="print-root" id="niaga-print">
            <LetterDoc app={job.app} fields={job.fields} mode={job.mode} />
          </div>,
          document.body,
        )
      : null;

  return {
    print: (app: NiagaApplication, fields: LetterFields, mode: DocMode) =>
      setJob({ app, fields, mode }),
    layer,
  };
}

import { PAYMENT } from "@/lib/parkpass/payment";
import type { Lang } from "@/lib/parkpass/i18n";

export type InfoSection = { heading: string; body: string };

export type InfoPageCopy = {
  title: string;
  lede: string;
  sections: InfoSection[];
};

type FooterCopy = {
  faqLink: string;
  privacyLink: string;
  termsLink: string;
  rights: string;
  faq: InfoPageCopy;
  privacy: InfoPageCopy;
  terms: InfoPageCopy;
};

const en: FooterCopy = {
  faqLink: "Frequently asked questions",
  privacyLink: "Security and privacy",
  termsLink: "Terms and conditions",
  rights: "© 2026 mattsu",
  faq: {
    title: "Frequently asked questions",
    lede: "Short answers for applying, paying, and keeping a campus parking permit.",
    sections: [
      {
        heading: "How do I apply?",
        body: "Use the form on the front page. Add your details, the vehicle, and the rental dates. Upload your driving licence, vehicle insurance, road tax, and identification card.",
      },
      {
        heading: "Where do I pay?",
        body: `After the application is accepted, the amount and the campus account appear under My applications. Pay Akaun Amanah UiTM Cawangan Selangor Kampus Dengkil, Bank Islam Malaysia Berhad, account ${PAYMENT.accountNumber}, then upload the receipt.`,
      },
      {
        heading: "When can I see the bay?",
        body: "The bay stays hidden until the payment is confirmed.",
      },
      {
        heading: "When do I receive the approval letter?",
        body: "The letter is not issued while the payment is unpaid. After the payment is confirmed and the letter is added, the PDF is emailed to you and can be downloaded from My applications.",
      },
      {
        heading: "How long are my details kept?",
        body: "Personal details and uploaded documents are deleted 30 days after a rejection, or 30 days after the rental ends. The sign-in account is kept.",
      },
      {
        heading: "How do I change the language?",
        body: "Use EN or BM at the top of the page. The name Laman ASiD stays the same.",
      },
    ],
  },
  privacy: {
    title: "Security and privacy",
    lede: "What Laman ASiD keeps, who can open it, and when it is removed.",
    sections: [
      {
        heading: "Your sign-in",
        body: "The account uses your email and a password. Do not share the password.",
      },
      {
        heading: "What is stored",
        body: "An application stores your name, phone number, address, vehicle details, rental dates, and the files you upload: licence, insurance, road tax, identification card, payment receipt, and approval letter.",
      },
      {
        heading: "Who can open the files",
        body: "The files are private. They are not published on the site. You can open your own files from My applications. People who review campus permits can open them too.",
      },
      {
        heading: "When details are removed",
        body: "Personal details and uploaded documents are deleted 30 days after a rejection, or 30 days after the rental ends. The sign-in account remains so you can apply again.",
      },
    ],
  },
  terms: {
    title: "Terms and conditions",
    lede: "By sending an application you agree to these points.",
    sections: [
      {
        heading: "Your application",
        body: "Give details that are true, and upload documents that belong to you. Include the start date and the end date of the rental.",
      },
      {
        heading: "Payment",
        body: `After the application is accepted, pay the amount shown into Akaun Amanah UiTM Cawangan Selangor Kampus Dengkil, Bank Islam Malaysia Berhad, account ${PAYMENT.accountNumber}, and upload the receipt.`,
      },
      {
        heading: "Bay and letter",
        body: "The bay stays hidden, and the approval letter is not issued, until the payment is confirmed. The letter is then available on My applications and emailed to you.",
      },
      {
        heading: "Keeping of records",
        body: "Personal details and uploaded documents are removed 30 days after a rejection, or 30 days after the rental ends. See Security and privacy for what is stored.",
      },
    ],
  },
};

const ms: FooterCopy = {
  faqLink: "Soalan lazim",
  privacyLink: "Keselamatan dan privasi",
  termsLink: "Terma dan syarat",
  rights: "© 2026 mattsu",
  faq: {
    title: "Soalan lazim",
    lede: "Jawapan ringkas untuk memohon, membayar, dan menyimpan permit parkir kampus.",
    sections: [
      {
        heading: "Bagaimana saya memohon?",
        body: "Guna borang di halaman depan. Isi butiran anda, kenderaan, dan tarikh sewaan. Muat naik lesen memandu, insurans kenderaan, cukai jalan, dan kad pengenalan.",
      },
      {
        heading: "Ke mana saya perlu bayar?",
        body: `Selepas permohonan diterima, jumlah dan akaun kampus muncul di Permohonan saya. Bayar ke Akaun Amanah UiTM Cawangan Selangor Kampus Dengkil, Bank Islam Malaysia Berhad, akaun ${PAYMENT.accountNumber}, kemudian muat naik resit.`,
      },
      {
        heading: "Bila saya boleh nampak petak?",
        body: "Petak kekal tersembunyi sehingga bayaran disahkan.",
      },
      {
        heading: "Bila saya terima surat kelulusan?",
        body: "Surat tidak dikeluarkan selagi bayaran belum disahkan. Selepas bayaran disahkan dan surat dimuat naik, PDF dihantar melalui e-mel dan boleh dimuat turun di Permohonan saya.",
      },
      {
        heading: "Berapa lama butiran saya disimpan?",
        body: "Butiran peribadi dan dokumen yang dimuat naik dipadam 30 hari selepas ditolak, atau 30 hari selepas sewaan tamat. Akaun log masuk dikekalkan.",
      },
      {
        heading: "Bagaimana saya tukar bahasa?",
        body: "Guna EN atau BM di bahagian atas halaman. Nama Laman ASiD kekal sama.",
      },
    ],
  },
  privacy: {
    title: "Keselamatan dan privasi",
    lede: "Apa yang Laman ASiD simpan, siapa boleh membukanya, dan bila ia dibuang.",
    sections: [
      {
        heading: "Log masuk anda",
        body: "Akaun menggunakan e-mel dan kata laluan. Jangan berkongsi kata laluan.",
      },
      {
        heading: "Apa yang disimpan",
        body: "Permohonan menyimpan nama, nombor telefon, alamat, butiran kenderaan, tarikh sewaan, dan fail yang dimuat naik: lesen, insurans, cukai jalan, kad pengenalan, resit bayaran, dan surat kelulusan.",
      },
      {
        heading: "Siapa boleh buka fail",
        body: "Fail adalah peribadi. Ia tidak dipaparkan secara terbuka. Anda boleh buka fail sendiri di Permohonan saya. Orang yang menyemak permit kampus juga boleh membukanya.",
      },
      {
        heading: "Bila butiran dibuang",
        body: "Butiran peribadi dan dokumen yang dimuat naik dipadam 30 hari selepas ditolak, atau 30 hari selepas sewaan tamat. Akaun log masuk kekal supaya anda boleh memohon semula.",
      },
    ],
  },
  terms: {
    title: "Terma dan syarat",
    lede: "Dengan menghantar permohonan, anda bersetuju dengan perkara ini.",
    sections: [
      {
        heading: "Permohonan anda",
        body: "Berikan butiran yang benar, dan muat naik dokumen yang milik anda. Sertakan tarikh mula dan tarikh tamat sewaan.",
      },
      {
        heading: "Bayaran",
        body: `Selepas permohonan diterima, bayar jumlah yang ditunjukkan ke Akaun Amanah UiTM Cawangan Selangor Kampus Dengkil, Bank Islam Malaysia Berhad, akaun ${PAYMENT.accountNumber}, dan muat naik resit.`,
      },
      {
        heading: "Petak dan surat",
        body: "Petak kekal tersembunyi, dan surat kelulusan tidak dikeluarkan, sehingga bayaran disahkan. Surat kemudian tersedia di Permohonan saya dan dihantar melalui e-mel.",
      },
      {
        heading: "Penyimpanan rekod",
        body: "Butiran peribadi dan dokumen yang dimuat naik dibuang 30 hari selepas ditolak, atau 30 hari selepas sewaan tamat. Lihat Keselamatan dan privasi untuk apa yang disimpan.",
      },
    ],
  },
};

export function footerCopy(lang: Lang): FooterCopy {
  return lang === "ms" ? ms : en;
}

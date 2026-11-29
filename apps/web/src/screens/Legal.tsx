import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { CONTACT_EMAIL } from '@/lib/contact';
import { formatEventDate } from '@/lib/format';
import { usePageMeta } from '@/lib/hooks';

const UPDATED = '2026-11-29';
const REFUND_DAYS = 7;

function Mail() {
  return <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;
}

function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <article className="page-col">
      <div className="prose-page">
        <h1>{title}</h1>
        <p className="prose-page__updated">Last updated {formatEventDate(UPDATED)}</p>
        {children}
      </div>
    </article>
  );
}

export function Privacy() {
  usePageMeta('Privacy policy', 'What Finishroll stores, why, how long, and how to have a photo removed. No face scanning.');
  return (
    <LegalPage title="Privacy policy">
      <p>
        Finishroll helps runners find their photos from a race. This page explains what we store, why, for how
        long, and how to have a photo removed.
      </p>

      <h2>Bib numbers only, no face scanning</h2>
      <p>
        Photos are matched only by the number printed on a bib. We <strong>do not</strong> scan, store or
        match faces. A face is biometric data under Indonesia's Personal Data Protection Law (UU PDP), and
        Komdigi said in October 2025 that face data needs explicit consent. We choose not to process it at
        all.
      </p>
      <p>
        When a photographer uploads a photo without typing the bib numbers, an automated model reads the
        digits on the bibs in the watermarked preview. Only those numbers are kept.
      </p>

      <h2>What we store</h2>
      <ul>
        <li>Photos uploaded by organizers and photographers, with the bib numbers read from them.</li>
        <li>For purchases: your email, the bib number you searched, what you bought and the payment status.</li>
        <li>For studio accounts: name, email and a hashed password (never the password itself).</li>
        <li>For removal requests: your email, your reason and the photo it concerns.</li>
        <li>Basic request logs (such as IP address) to keep the service secure and stop abuse.</li>
      </ul>
      <p>
        Payments are processed by Midtrans. Finishroll never sees or stores your card, bank account or e-wallet
        details.
      </p>

      <h2>Why we use it</h2>
      <ul>
        <li>To show you your photos and deliver the ones you bought.</li>
        <li>To email your receipt and download link, and to answer refund or removal requests.</li>
        <li>To split each sale between the organizer and photographers.</li>
        <li>To meet payment and tax record-keeping duties.</li>
      </ul>
      <p>We don't sell your data and we don't send marketing email.</p>

      <h2>Who can see what</h2>
      <p>
        Anyone who types a matching bib number in a published gallery can see the watermarked previews.
        Originals open only through a paid order link, or for everyone at a free-download event. Organizers
        see the orders for their own events (email, bib, amount); photographers on the event team see their
        photos and their share.
      </p>

      <h2>How long we keep it</h2>
      <ul>
        <li>Photos stay while the event is on Finishroll. Organizers can archive the event or delete photos at any time, and deleted photos are removed from storage.</li>
        <li>Order records are kept as long as payment and tax rules require.</li>
        <li>Removal requests are kept with the decision, so the photo isn't put back by mistake.</li>
        <li>Studio accounts are kept until you ask us to close yours.</li>
      </ul>

      <h2>Having a photo removed</h2>
      <p>
        Open the photo in the gallery, press <strong>Ask to remove this photo</strong>, and add your email and
        a short reason. The request goes to the event's organizer, who decides whether to remove the photo.
        If you need more help, email <Mail />.
      </p>

      <h2>Your rights and contact</h2>
      <p>
        You can ask to see, correct or delete the personal data we hold about you. Email <Mail /> and we'll
        reply within a reasonable time. See also the <Link to="/terms">terms</Link>.
      </p>
    </LegalPage>
  );
}

export function Terms() {
  usePageMeta('Terms', 'The terms for runners who buy photos, and for organizers and photographers who sell them on Finishroll.');
  return (
    <LegalPage title="Terms">
      <p>By using Finishroll you agree to these short terms. If you don't agree, please don't use the service.</p>

      <h2>For runners</h2>
      <ul>
        <li>A purchase covers the photos with the bib number you searched at that event, as listed in your order.</li>
        <li>"All my photos" covers every photo with your bib number in the gallery when you pay.</li>
        <li>Photos are for personal use, including sharing on social media. Commercial use needs the photographer's permission.</li>
        <li>Your order link is your proof of purchase. Keep it safe; anyone with the link can download the photos.</li>
        <li>Prices are in Indonesian rupiah and include any fees shown at checkout.</li>
      </ul>

      <h2>Refunds</h2>
      <p>
        Digital photos can be downloaded as soon as you pay, so purchases can't be cancelled afterwards, with
        one exception: if a photo you bought isn't you, ask within {REFUND_DAYS} days of your purchase. Use{' '}
        <strong>Ask to remove this photo</strong> on that photo in the gallery, or email <Mail /> with your
        order link. We refund the price of those photos to your original payment method. Expired or failed
        payments aren't charged.
      </p>

      <h2>For organizers and photographers</h2>
      <ul>
        <li>Only upload photos you have the rights to, from events you work on.</li>
        <li>Copyright in each photo stays with the photographer who took it.</li>
        <li>Answer removal requests fairly and promptly.</li>
        <li>Don't upload photos that are unlawful or that runners would reasonably not expect to be published.</li>
      </ul>

      <h2>Fees and payouts</h2>
      <ul>
        <li>
          Finishroll takes the platform fee for your plan from each sale (see <Link to="/pricing">pricing</Link>). The
          rest is split between the organizer and the event's photographers, using the photographer share set
          for the event and the number of photos each one shot in the order.
        </li>
        <li>Every split is recorded per sale and can be exported from the studio as CSV.</li>
        <li>Refunded sales are taken out of the split for that order.</li>
        <li>How and when shares are paid out is confirmed with the organizer in writing before the first payout.</li>
      </ul>

      <h2>Removal requests</h2>
      <p>
        Anyone in a photo can ask for it to be removed. The organizer reviews each request in the studio and
        either removes the photo (which deletes the original too) or keeps it. Photos that are removed after a
        purchase are no longer downloadable.
      </p>

      <h2>Everything else</h2>
      <p>
        We may suspend an event that breaks the law or these terms. We may update these terms; important
        changes are announced on this page with a new date. Questions? Email <Mail />. See also the{' '}
        <Link to="/privacy">privacy policy</Link>.
      </p>
    </LegalPage>
  );
}

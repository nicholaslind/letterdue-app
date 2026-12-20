import { useEffect, useMemo, useState, type ReactNode } from "react";
import { HelpMarks, HelpPalette } from "@/components/help-marks";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { Input } from "@/components/ui/input";

type Plan = "free" | "pro" | "studio";

const JUMP = [
  { id: "top", label: "Top questions" },
  { id: "start", label: "Start" },
  { id: "desk", label: "The desk" },
  { id: "icons", label: "Icons" },
  { id: "palette", label: "Palette" },
  { id: "invoice", label: "Write an invoice" },
  { id: "ask", label: "Ask to be paid" },
  { id: "people", label: "People" },
  { id: "office", label: "The office" },
  { id: "tools", label: "Tools" },
  { id: "plans", label: "Plans" },
  { id: "connect", label: "Get paid" },
  { id: "studio", label: "Studio" },
  { id: "account", label: "Account" },
];

export function HelpGuide() {
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();

  return (
    <div className="min-h-dvh">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-5 py-12 sm:px-8">
        <p className="text-xs tracking-[0.2em] text-clay uppercase">Help</p>
        <h1 className="mt-3 font-display text-5xl tracking-tight">How the desk works.</h1>
        <p className="mt-4 max-w-xl text-lg text-ink-soft">
          Walkthroughs for Free, Pro, and Studio. Open a title. Stay on your invoice — this page opened in its own tab.
        </p>

        <div className="mt-8">
          <Input
            className="mt-0"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search help — pay link, seats, PDF…"
            aria-label="Search help"
          />
        </div>

        {!needle ? (
          <nav className="mt-5 flex flex-wrap gap-2" aria-label="Jump to section">
            {JUMP.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                className="inline-flex h-10 items-center rounded-md bg-sheet px-3 text-sm font-semibold text-clay ring-1 ring-clay hover:bg-clay hover:text-clay-fg"
              >
                {item.label}
              </a>
            ))}
          </nav>
        ) : null}

        <div className="help-guide mt-10 space-y-10">
          <Section id="top" kicker="Start here" title="Top asked questions">
            <Fold q={needle} title="Do I need an account to invoice?" plans={["free"]} hay="sign up login free desk">
              <P>No. Open the desk and write. The free desk never asks you to sign in. An account is only for Pro and Studio, so the watermark comes off and the desk follows you to another device.</P>
            </Fold>
            <Fold q={needle} title="How do I take the Letterdue credit off the PDF?" plans={["pro", "studio"]} hay="watermark credit pdf">
              <P>That’s Pro. Unlock on Pricing, create your login with the email you paid with, and the credit comes off. Studio seats get the same. If you miss the bar, pick the Letterdue template on the invoice — same Atelier letter, credit stays on.</P>
            </Fold>
            <Fold q={needle} title="How do clients pay me?" plans={["pro", "studio"]} hay="stripe connect pay link card">
              <P>Connect Stripe in Settings, then Copy pay link on the invoice. They pay by card. The money lands in your Stripe — Letterdue only marks the invoice paid. See Get paid below for the whole walkthrough.</P>
            </Fold>
            <Fold q={needle} title="Does Letterdue keep the card money?" plans={["pro", "studio"]} hay="payout destination charge merchant">
              <P>No. You are the merchant. Pay links are destination charges to the Stripe account you connected. Letterdue’s cut is the Pro or Studio subscription, not a slice of the invoice.</P>
            </Fold>
            <Fold q={needle} title="Can I email the invoice from Letterdue?" plans={["free", "pro"]} hay="send mail ask to be paid">
              <P>Free: copy the letter or open your own mail app. Pro: Send from Letterdue, PDF attached. Replies go to the email on your letterhead — put a real one there first.</P>
            </Fold>
            <Fold q={needle} title="What’s the difference between Pro and Studio?" plans={["pro", "studio"]} hay="seats floor firm">
              <P>Pro is one person: watermark off (keep the Letterdue letter if you want it), Ledger and Bond, send, nudges, resend, pay links, logo on the paper, signatures, ten letterheads, saved services, CSV, a login that holds the desk. Studio is five of those seats on one bill. Firm Stripe shares People and The floor. Each seat is a private Pro desk — own Stripe, own list. The owner switches in Settings.</P>
            </Fold>
            <Fold q={needle} title="Where does Studio money land?" plans={["studio"]} hay="firm each seat payout">
              <P>Default is Firm Stripe: every seat’s pay link deposits to the owner’s connected Stripe, People is one list, The floor is one board. Switch to Each seat and every login becomes a private Pro desk — own Stripe, own People, The floor off. Switch back and personal Stripe on other seats disconnects, People and The floor come back. Confirm either way. It changes where client money goes.</P>
            </Fold>
            <Fold q={needle} title="I deleted the sample saved services. Will they come back?" plans={["pro"]} hay="crawfish hydrilla default services">
              <P>No. New accounts get the sample list once. Remove one or all of them and they stay gone. Your own services are never overwritten.</P>
            </Fold>
            <Fold q={needle} title="What size is the PDF?" plans={["free", "pro"]} hay="letter 8.5 print">
              <P>US Letter, 8.5 × 11 inches. What you see on the paper is what prints. Don’t scale the window hoping the PDF will change — it won’t.</P>
            </Fold>
            <Fold q={needle} title="How do I cancel Pro or Studio?" plans={["pro", "studio"]} hay="billing portal unsubscribe">
              <P>Settings → Manage billing. That’s Stripe’s portal. Cards never sit on Letterdue. Invited seats and the complimentary desk don’t see Manage billing — only the person who pays the plan.</P>
            </Fold>
          </Section>

          <Section id="start" kicker="Free" title="Open the desk">
            <Fold q={needle} title="Make a free invoice with no account" plans={["free"]} hay="landing get started">
              <P>From the home page, Make a free invoice. Or Open studio in the header. You land on The desk. Nothing to install.</P>
              <Shot src="/help/landing.jpg" alt="Letterdue home page with a sample invoice letter" caption="The front door. The paper on the right is a real letter, not a mock." />
              <How
                steps={[
                  "Click Make a free invoice.",
                  "The desk shows who owes you and the list of letters.",
                  "New invoice starts a draft. Fill the client and the lines. Print / Save PDF when it’s a letter.",
                ]}
              />
            </Fold>
          </Section>

          <Section id="desk" kicker="The desk" title="Who owes you">
            <Fold q={needle} title="Read the numbers" plans={["free", "pro", "studio"]} hay="outstanding overdue collected jar year">
              <P>The board at the top is the tab. Who owes you is open invoices — drafts, sent, anything not paid or void. Overdue is sent and past the due date. Collected is paid this calendar year. Jar is your tax % of that. The line is money that came in vs money that went late, every month of the year. Hover a month for the numbers. The year menu under the board filters the list. Long lists paginate — ten letters on a page, Previous / Next. Select all still grabs the whole filtered set, not just this page.</P>
              <Shot src="/help/desk.jpg?v=2" alt="The desk with the tab, in vs late chart, and clients with a balance" caption="The desk. The tab, the chart, then clients with a balance above the list." />
              <How
                steps={[
                  "Search by name or invoice number.",
                  "Filter All kinds / Invoices / Estimates / Bids, then Draft / Sent / Accepted / Paid / Void.",
                  "Open a row to edit the letter. Tick boxes to delete more than one.",
                  "Clients with a balance: four at a time, past due first. Latest opens the last letter. All jumps to People.",
                  "On a sent letter, Resend emails the current PDF and pay link — whatever you last saved, not the old one. PDF only dims itself while it saves. Neighbors stay put.",
                ]}
              />
            </Fold>
          </Section>

          <Section id="icons" kicker="Marks" title="Icons">
            <Fold q={needle} title="What each mark is" plans={["free", "pro", "studio"]} hay="icons marks pdf resend void delete nudge alarm always never new edit all latest">
              <P>
                Letters on the desk and The floor, and people on the list, use these marks instead of long button names.
                Hover a mark to read it. Nudge, Resend, and Always / Never are Pro and Studio.
              </P>
              <HelpMarks />
            </Fold>
          </Section>

          <Section id="palette" kicker="Color" title="Palette">
            <Fold q={needle} title="The colors we use" plans={["free", "pro", "studio"]} hay="palette colors clay navy sage cream paper letterhead people tint">
              <P>
                Letter tabs in the office use the ten darker chips. People use those same ten, in order, before a color
                repeats. The creams are the page wash — not client cards.
              </P>
              <HelpPalette />
            </Fold>
          </Section>

          <Section id="invoice" kicker="The letter" title="Write an invoice">
            <Fold q={needle} title="Fill the letter" plans={["free", "pro"]} hay="line items template estimate deposit">
              <P>Left side is the form. Right side is the paper — US Letter, live. On a phone or iPad, Edit and Paper tabs swap them in every orientation so nothing squishes.</P>
              <Shot src="/help/invoice-pro.jpg?v=2" alt="New invoice form on the left and live Atelier letter on the right" caption="The letter. Kind, template, status, client — the paper follows as you type." />
              <How
                steps={[
                  "Pick Invoice, Estimate, or Bid.",
                  "Atelier is free for invoices and estimates. Ledger and Bond are Pro. A bid is its own letter — job, scope, price schedule, not included, valid until, and a line for them to accept.",
                  "Client name autocompletes from People. Email and address fill if we know them.",
                  "Add lines: description, qty, rate. Qty can be ea or hrs — hours print as hours on the letter.",
                  "Tax, discount, notes, due date, and Net days live on the form and on the letterhead.",
                  "Bill next month copies the letter forward. Split deposit makes a 50% invoice and a remainder.",
                  "Repeat monthly: when the month turns, a new draft of this letter lands on the desk. You send it. The clock does it even if the desk is closed.",
                  "Record payment types an amount in — it shows as a minus on the letter.",
                ]}
              />
            </Fold>
            <Fold q={needle} title="Send a bid on a job" plans={["free", "pro"]} hay="bid quote proposal construction scope exclusions">
              <P>
                A bid is not an invoice. It’s the offer: this job, this scope, this number, good until a date. Construction
                folks send these. Estimates are a lighter guess. Invoices are the bill after they say yes.
              </P>
              <How
                steps={[
                  "Kind → Bid. Number becomes BID-____. Valid until defaults to 30 days.",
                  "Client is who you’re bidding. Job and job site are the work and where it is — they can differ.",
                  "Scope of work is sentences. Price schedule is the money. Not included is permits, rock, paint, the extras.",
                  "The paper has an acceptance line. They sign that. You don’t send a pay link on a bid.",
                  "They accepted — make an invoice keeps this bid and opens a new invoice with the same lines. The bid is marked Accepted. Do it again and it just opens that invoice.",
                  "Send from Letterdue (Pro) puts an Accept this bid link in the email. They tap it — no login. You get a note, and the invoice lands on your desk as a draft.",
                  "Tools → Bid can price hours and buffer, then Start a bid with this number.",
                ]}
              />
            </Fold>
            <Fold q={needle} title="Print / Save PDF" plans={["free", "pro"]} hay="download pdf printer">
              <P>Print / Save PDF on the invoice. The file is always US Letter. Free PDFs carry a small Letterdue credit at the bottom. Pro takes it off — you can still pick the Letterdue letter if you want the credit on purpose.</P>
            </Fold>
          </Section>

          <Section id="ask" kicker="Mail" title="Ask to be paid">
            <Fold q={needle} title="Write the reminder" plans={["free", "pro"]} hay="polite firm final tone">
              <P>On every invoice, under the form: Ask to be paid. Pick Polite, Firm, Final, or Yours. The subject and body fill from the letter. You can rewrite them.</P>
              <Shot src="/help/invoice-ask.jpg?v=2" alt="Ask to be paid panel with tone, to, subject, email body, and send" caption="The letter you send. To follows the client email unless you change it." />
              <How
                steps={[
                  "Free: copy the text into your own mail, or open your mail app. Become Pro to send.",
                  "Pro: Add pay link drops the live card link into the body. Add PDF attaches the letter for Send — it does not download to you.",
                  "Send from Letterdue mails it with the PDF. The draft becomes Sent if it was still a draft.",
                  "From the desk, Resend on a sent letter mails the current PDF and pay link again — whatever you last saved. Same button is on The floor.",
                  "Nudges (Pro): Settings → on for everyone, 3 / 7 / 14 / 21 days after that letter’s last send, a time. Drafts never auto-send. On a letter (desk or floor) and on People: Shop / Always / Never. Always uses those days and that hour even if Shop is off. Never skips them. The mail is the current PDF and a fresh pay link — same as Resend. The server sends even if you’re not at the desk. Send what’s due now mails every sent letter that’s already due, with a confirm first.",
                  "Replies go to the email on your letterhead. If that’s empty, we stop you.",
                ]}
              />
            </Fold>
          </Section>

          <Section id="people" kicker="People" title="Clients">
            <Fold q={needle} title="Keep a list of who you bill" plans={["free", "pro", "studio"]} hay="clients add edit">
              <P>People is your client list. New accounts get a few sample names so the tab isn’t empty. Add your own. Delete the samples if you don’t want them.</P>
              <Shot src="/help/people.jpg?v=2" alt="The firm’s people list with colored client cards and filters" caption="Filter All, Owes you, Paid up, No invoices. Open a card for their letters." />
              <How
                steps={[
                  "Add a name, email, address. We only add someone when you send (or mark paid) and the email isn’t already on the list — not while you type. Same email is the same person, never twice. No email, no card.",
                  "Pro: Import CSV and Export CSV. Columns: name, email, address. Same email updates instead of doubling. Export is the list as it sits.",
                  "Edit a person and every invoice under that name updates.",
                  "New invoice from a card starts a letter already addressed. Pick a name on the letter and email + address fill.",
                  "Studio on Firm Stripe: one People list for every seat, merged by email. Switch to Each seat and each login keeps their own list. Switch back to Firm and we merge by email — no duplicates.",
                  "Latest / All / Edit / New invoice are the same icon buttons as the desk. Ten people on a page. Select all still grabs the filtered list.",
                ]}
              />
            </Fold>
            <Fold q={needle} title="Always, Never, Shop" plans={["pro", "studio"]} hay="nudge always never shop resend auto people invoice">
              <P>Three layers, one clock. Settings is when. People is this customer. The letter is the exception.</P>
              <How
                steps={[
                  "Settings — the shop clock. On/off, 3 / 7 / 14 / 21 days after last send, the hour. Green on a letter means it’s following this clock and the clock is on.",
                  "People — this customer. Always / Shop / Never stamps all of their open sent letters. Never on Hale stops Hale’s auto mail. You can still Always one invoice after that.",
                  "The letter — exception for that PDF only. Always this job even if Hale is Never. Never this job even if Hale is Always.",
                  "Drafts, void, paid, and accepted never get an alarm. PDF still downloads.",
                  "Studio on Firm Stripe: the owner’s Settings clock is the firm clock. Seats see it; they can’t change it. Each seat: every login gets their own Pro clock.",
                ]}
              />
            </Fold>
          </Section>

          <Section id="office" kicker="The office" title="Letterheads, signatures, services">
            <Fold q={needle} title="Set the letterhead" plans={["free", "pro"]} hay="from address net days tax jar logo">
              <P>The office is the shop: letterheads, then (Pro) signatures and saved services. The preview on the right is the same US Letter as print.</P>
              <Shot src="/help/office-pro.jpg" alt="The office letterhead editor with a live preview" caption="Business name, owner, email, phone, address, logo. Net days and the tax jar sit together." />
              <How
                steps={[
                  "Type the From lines. Save keeps the slot. The active letterhead is what new invoices use.",
                  "Free: one letterhead. Pro: up to ten. Add letterhead copies your company onto a new tab — it does not start a second business.",
                  "Pro: Choose logo sits on the preview. Click the logo to move or resize. Save letterhead hides the handle — click the logo again to bring it back.",
                  "Each tab has its own color and layout (Atelier / Ledger / Bond). Ledger and Bond still need Pro on the invoice. Paid desks can still pick the Letterdue letter if they want the credit on the paper.",
                  "Net days sets the due date. Tax jar is the percent you set aside — it shows on the invoice math, not as a line the client pays.",
                ]}
              />
            </Fold>
            <Fold q={needle} title="Saved services" plans={["pro", "studio"]} hay="rate card crawfish add service">
              <P>Pro only, in The office. A short rate card. On an invoice, Add a saved service… drops the description and rate as a line.</P>
              <P>New Pro desks get a few sample services once, so you can see how a rate card reads. Remove them whenever you want — they do not come back.</P>
            </Fold>
            <Fold q={needle} title="Signatures" plans={["pro", "studio"]} hay="sign pad draw">
              <P>Pro: draw or upload a signature in The office. Pick which one is active. It prints on the letter. Up to six.</P>
            </Fold>
          </Section>

          <Section id="tools" kicker="Workshop" title="Rate, Bid, Late, Raise">
            <Fold q={needle} title="Four calculators. All free." plans={["free"]} hay="hourly take-home fee paragraph">
              <P>Tools is math. It does not write invoices for you. Use the number, then put it on a letter.</P>
              <Shot src="/help/tools.jpg" alt="Rate tool showing take-home, weeks off, and hourly" caption="Rate: take-home first. The big number is the hourly, not a hope." />
              <How
                steps={[
                  "Rate — take-home you want, weeks off, billable hours, tax jar. It gives hourly, day, and week.",
                  "Bid — hours × the rate, a buffer percent, revision hours. That’s the letter amount.",
                  "Late — what’s still due, how many days, a fee you can stand behind.",
                  "Raise — a percent, a date, a paragraph you can paste into Ask to be paid.",
                ]}
              />
              <Shot src="/help/tools-bid.jpg" alt="Bid tool with hours, buffer, and a total" caption="Bid. Buffer is the extra round they swore they wouldn’t need." />
            </Fold>
          </Section>

          <Section id="plans" kicker="Pro & Studio" title="Unlock, then make a login">
            <Fold q={needle} title="What each plan is" plans={["free", "pro", "studio"]} hay="pricing 9 79 29 279">
              <Shot src="/help/pricing.jpg?v=2" alt="Pricing page with Desk, Pro, and Studio" caption="No trial. No trap. Desk is free forever." />
              <ul className="mt-4 space-y-2 text-sm text-ink-soft">
                <li>
                  <strong className="text-ink">Desk · $0</strong> — unlimited invoices, estimates, and bids, Atelier, one letterhead, who-owes-you, People, tax and partials, split deposit, desk tools (rate, bid, late, raise), copy Ask to be paid, a Letterdue credit on the PDF. No account.
                </li>
                <li>
                  <strong className="text-ink">Pro · $79/year or $9/month</strong> — credit off (keep the Letterdue letter if you want it), Ledger + Bond, ten letterheads, place your logo, six signatures, saved services, send from Letterdue (PDF attached), nudges 3 / 7 / 14 / 21 days, resend, Stripe pay links with no cut of the invoice, login sync, CSV in and out.
                </li>
                <li>
                  <strong className="text-ink">Studio · $279/year or $29/month</strong> — five Pro seats, invite work emails. Firm Stripe: one bank, shared People, The floor. Each seat: private Pro desks, own Stripe. Switch in Settings; confirm first. Five separate Pros would be $395.
                </li>
                <li>
                  <strong className="text-ink">More than five seats</strong> — email hello@letterdue.com. A private Stripe link. Nothing extra goes on the site.
                </li>
              </ul>
            </Fold>
            <Fold q={needle} title="Create the login after you pay" plans={["pro", "studio"]} hay="password google x checkout">
              <P>Checkout is Stripe. After it succeeds you land on Create your Pro login. Use the same email you paid with (or the one you were invited with). Password at least 8 characters. Google or X work if that’s the email you paid with.</P>
              <Shot src="/help/login.jpg?v=2" alt="Create your Pro login form with email, password, Google, and X" caption="Accounts are for Pro and Studio. The free desk never needs one." />
              <How
                steps={[
                  "Pay on Pricing.",
                  "Create login with that email.",
                  "You land on the desk. Watermark is off. The desk syncs to this login.",
                  "Invited Studio seats skip checkout. They open the invite, set a password, and they’re in.",
                ]}
              />
            </Fold>
          </Section>

          <Section id="connect" kicker="Pay links" title="Get paid with Stripe Connect">
            <Fold q={needle} title="Step by step: connect the account that receives money" plans={["pro", "studio"]} hay="onboarding bank ssn ein express dashboard">
              <P>
                Pay links need a Stripe account in your name — not Letterdue’s. You do this once. After that, Copy pay link on any invoice.
              </P>
              <Shot src="/help/account.jpg?v=2" alt="Settings Pro account with invoice pay links, password, and CSV" caption="Settings. Pay links and billing live here. Letterheads stay in The office." />
              <How
                steps={[
                  "Sign in on Pro or Studio. Invited seats only connect Stripe if the owner set Each seat. On Firm Stripe, only the owner connects.",
                  "Open Settings (the tab, not The office). Under Invoice pay links, click Connect Stripe to get paid.",
                  "Stripe opens their form. Sign in to Stripe or create a Stripe login. Use the email you want payouts and tax forms on.",
                  "Say who you are. Individual if you invoice as yourself. Company if the letter is an LLC or shop.",
                  "Identity. Legal name, date of birth, home or business address. Individuals: last four of SSN. Companies: EIN.",
                  "What you sell. A short description is enough — design, services, the work on the letters. A website helps; if you don’t have one yet, that’s fine.",
                  "Bank. Routing number and account number for the checking account where payouts should land. This is your bank, not Letterdue’s.",
                  "Submit. Stripe sends you back to Letterdue. The button becomes Update payouts. Stripe dashboard opens the Express view — balances, payouts, disputes.",
                  "The first payout can take a couple of days while Stripe checks the bank. After that, payouts run on Stripe’s regular schedule (often two business days).",
                  "If Stripe asks for another document later, click Update payouts and finish it. Pay links pause until they have what they need.",
                ]}
              />
              <P>
                Letterdue never sees your bank numbers or SSN. Those stay with Stripe. You are the merchant of record for the invoices. You handle sales tax, refunds, and disputes on that Stripe account.
              </P>
            </Fold>
            <Fold q={needle} title="Copy a pay link and get marked paid" plans={["pro", "studio"]} hay="copy pay link destination charge">
              <How
                steps={[
                  "Open the invoice. Copy pay link. It’s on the clipboard with the amount due.",
                  "Or in Ask to be paid, Add pay link — it pastes into the email body, then Send from Letterdue.",
                  "The client opens the link, pays by card on Stripe.",
                  "Letterdue records the payment on that invoice. You don’t type it in unless they paid some other way (check, cash) — then use Record payment.",
                  "If a pay fails they see a simple “nothing was charged” page. The invoice is still due. They can try again.",
                ]}
              />
              <P>If Connect isn’t finished, Copy pay link tells you to connect first — or, on Firm Stripe, that the owner hasn’t connected yet.</P>
            </Fold>
          </Section>

          <Section id="studio" kicker="Five seats" title="Studio, seats, and The floor">
            <Fold q={needle} title="Invite and revoke" plans={["studio"]} hay="owner member password work email">
              <P>The owner opens Settings. Studio seats: you plus four. Invite a work email. They set their own password. Revoke deletes their login immediately — confirm first.</P>
              <P>Members never see invite or revoke. They don’t see Manage billing. On Firm Stripe they work the desk, People, and The floor. On Each seat they work a private Pro desk.</P>
            </Fold>
            <Fold q={needle} title="Firm Stripe or Each seat" plans={["studio"]} hay="payout mode confirm each seat before invite switch floor people">
              <How
                steps={[
                  "Firm Stripe (default): every seat’s pay link deposits to the company’s Stripe. People is one list. The floor is one board. Seats follow the owner’s nudge clock. They cannot connect a different Stripe.",
                  "Each seat: everyone connects their own Stripe — including the owner. The floor turns off. People is no longer shared. Each login is a private Pro desk with its own nudges. Turn it on before you invite anyone so new seats already invoice as themselves.",
                  "Switching asks you to confirm. Back to Firm disconnects personal Stripe on other seats and brings The floor and People back.",
                ]}
              />
            </Fold>
            <Fold q={needle} title="What Each seat does to The floor" plans={["studio"]} hay="private hide floor opt out each seat">
              <P>There is no extra toggle. The owner’s Firm / Each seat switch is the switch.</P>
              <How
                steps={[
                  "Each seat: The floor tab leaves every login. New letters stay on that person’s desk. Pay links use their Stripe.",
                  "Letters already on The floor stay there until you or the owner delete them. Nothing is erased by the switch.",
                  "If a seat is revoked, their login is wiped. Letters that were on The floor stay until someone deletes them.",
                  "Firm Stripe again: The floor and shared People come back.",
                ]}
              />
            </Fold>
            <Fold q={needle} title="The floor" plans={["studio"]} hay="total made growth void board csv">
              <P>The floor is Studio only. One live board of every seat’s sent, paid, accepted, and void letters. Drafts stay on that person’s desk until they send. The board refreshes on its own.</P>
              <Shot src="/help/floor.jpg?v=2" alt="The floor with growth chart, owed, overdue, seats, and the live letter list" caption="The floor. One board of every seat’s sent, paid, accepted, and void letters." />
              <How
                steps={[
                  "Total made is money that’s actually in. Growth is the last twelve months.",
                  "Filter All kinds / Invoices / Estimates / Bids, then Sent / Accepted / Paid / Void. Year and sort (due, amount, name) match The desk. Filter by whose desk. Ten letters on a page.",
                  "Void drops a letter out of the total but keeps the record. Delete is gone. Owner select all deletes or downloads the filtered set.",
                  "Owner can void or delete anyone’s. Other seats can void or delete their own.",
                  "PDF, Import CSV, and Export CSV are on the floor. Export is everyone on the firm. Import lands on your desk, then the floor. Invoice numbers stay unique across the firm.",
                ]}
              />
            </Fold>
          </Section>

          <Section id="account" kicker="This login" title="Password, billing, sign out">
            <Fold q={needle} title="Settings vs The office" plans={["free", "pro", "studio"]} hay="csv export sign out">
              <P>The office is paper: letterheads, signatures, services. Settings is the login: seats, pay links, billing, password, CSV, sign out.</P>
              <How
                steps={[
                  "Change password if this login has one. Google / X logins don’t.",
                  "Desk CSV (Pro): Import and Export on the desk. Export is this login’s letters — number, kind, client, status, totals, issued, due. Same files live in Settings. Free desks don’t get it.",
                  "Studio owner and Studio seats also get Floor CSV here: every seat’s letters. Same file as Export CSV on The floor.",
                  "Manage billing opens Stripe for the person who pays the plan.",
                  "Sign out leaves this login. The free guest desk on that browser is a different pile of letters.",
                ]}
              />
            </Fold>
            <Fold q={needle} title="Something’s stuck" plans={["free", "pro", "studio"]} hay="error hello support">
              <P>
                Try the search above. If the desk and this page still don’t cover it, write{" "}
                <a className="text-clay underline" href="mailto:hello@letterdue.com">
                  hello@letterdue.com
                </a>
                . Say whether you’re on Free, Pro, or Studio, and which email the login uses.
              </P>
            </Fold>
          </Section>
          <p className="help-empty">Nothing in help matches that. Try “pay link”, “seats”, or “PDF”.</p>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

function Section({
  id,
  kicker,
  title,
  children,
}: {
  id: string;
  kicker: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-6">
      <p className="text-xs tracking-[0.2em] text-clay uppercase">{kicker}</p>
      <h2 className="mt-2 font-display text-3xl tracking-tight">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Fold({
  title,
  plans,
  hay,
  q,
  children,
}: {
  title: string;
  plans: Plan[];
  hay?: string;
  q: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const show = useMemo(() => {
    if (!q) return true;
    return `${title} ${hay ?? ""} ${plans.join(" ")}`.toLowerCase().includes(q);
  }, [q, title, hay, plans]);
  useEffect(() => {
    const sync = () => setOpen(Boolean(q));
    sync();
    window.addEventListener("pageshow", sync);
    return () => window.removeEventListener("pageshow", sync);
  }, [q]);
  if (!show) return null;
  return (
    <details
      className="help-fold"
      open={open}
      onToggle={(e) => {
        const next = (e.currentTarget as HTMLDetailsElement).open;
        if (next !== open) setOpen(next);
      }}
    >
      <summary>
        <span className="flex min-w-0 flex-wrap items-center gap-2">
          <span>{title}</span>
          <span className="flex gap-1">
            {plans.map((p) => (
              <span
                key={p}
                className="inline-flex h-6 items-center rounded-full bg-paper-sunken px-2 text-[11px] font-semibold tracking-wide text-muted uppercase"
              >
                {p}
              </span>
            ))}
          </span>
        </span>
      </summary>
      <div className="help-body text-[15px] leading-relaxed text-ink-soft">{children}</div>
    </details>
  );
}

function P({ children }: { children: ReactNode }) {
  return <p>{children}</p>;
}

function Shot({ src, alt, caption }: { src: string; alt: string; caption?: string }) {
  return (
    <figure className="help-shot mt-5">
      <img src={src} alt={alt} loading="lazy" />
      {caption ? <figcaption className="bg-sheet px-4 py-2 text-sm text-muted">{caption}</figcaption> : null}
    </figure>
  );
}

function How({ steps }: { steps: string[] }) {
  return (
    <ol className="mt-5 space-y-3">
      {steps.map((step, i) => (
        <li key={step} className="flex gap-3">
          <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-clay text-sm font-semibold text-clay-fg">
            {i + 1}
          </span>
          <p className="pt-0.5">{step}</p>
        </li>
      ))}
    </ol>
  );
}

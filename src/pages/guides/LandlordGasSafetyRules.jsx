import GuideLayout, { List, Section } from './GuideLayout'

export default function LandlordGasSafetyRules() {
  return (
    <GuideLayout
      title="Landlord Gas Safety Rules: Checks, Deadlines and Access"
      description="How often landlords need a gas safety check, how to renew up to two months early without losing time, and what to do if a tenant refuses access."
      path="/guides/landlord-gas-safety-rules"
      intro="Landlords must have the gas appliances and flues they provide checked every 12 months by a Gas Safe registered engineer. Here is how the deadlines work, and what to do when access is a problem."
      sources={[
        { name: 'Gas Safety (Installation and Use) Regulations 1998, regulation 36', url: 'https://www.legislation.gov.uk/uksi/1998/2451/regulation/36' },
        { name: 'Regulation 36A: timing of checks', url: 'https://www.legislation.gov.uk/uksi/1998/2451/regulation/36A' },
        { name: 'HSE: gas safety for landlords and letting agents', url: 'https://www.hse.gov.uk/gas/domestic/faqlandlord.htm' },
      ]}
      next={{ name: 'What is a landlord gas safety record?', path: '/guides/landlord-gas-safety-record' }}
    >
      <Section title="How often checks are due">
        <p>
          Each appliance and flue must be checked within 12 months of being installed, and
          then at least every 12 months.
        </p>
      </Section>
      <Section title="Renewing early without losing time">
        <p>
          A check done in the last two months before the deadline counts as if it were done
          on the deadline itself. If the record runs out on 30 June, a check in May keeps 30
          June as the date the next 12 months run from.
        </p>
        <p>Check any earlier than that and the 12 months restart from the day of the check.</p>
      </Section>
      <Section title="Which appliances are covered">
        <p>
          The rules cover gas appliances and flues the landlord provides. A tenant’s own
          appliance is not the landlord’s to check, but the pipework it connects to
          still is. HSE also recommends including any flue it is connected to.
        </p>
      </Section>
      <Section title="If a tenant refuses access">
        <p>
          Landlords must take all reasonable steps to get the check done, and must never
          force entry. HSE says inspectors look for at least three attempts. It suggests:
        </p>
        <List items={[
          'leaving a notice saying a check was attempted, with contact details',
          'writing to explain that the check is a legal requirement for the tenant’s safety',
          'giving the tenant the chance to arrange their own appointment',
          'covering access for checks in the tenancy agreement',
        ]} />
        <p>Keep a note of every attempt.</p>
      </Section>
      <Section title="After the check">
        <p>
          Give existing tenants a copy of the record within 28 days, and new tenants a copy
          before they move in. Any safety defect on the record needs putting right promptly.
        </p>
      </Section>
    </GuideLayout>
  )
}

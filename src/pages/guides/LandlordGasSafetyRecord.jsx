import GuideLayout, { List, Section } from './GuideLayout'

export default function LandlordGasSafetyRecord() {
  return (
    <GuideLayout
      title="What Is a Landlord Gas Safety Record?"
      description="What a landlord gas safety record (formerly CP12) must include by law, who can issue one, who gets a copy and how long to keep it."
      path="/guides/landlord-gas-safety-record"
      intro="A landlord gas safety record is the document a Gas Safe registered engineer completes after checking the gas appliances and flues in a rented home. Many people still call it a CP12, its old form name, or a gas safety certificate."
      sources={[
        { name: 'Gas Safety (Installation and Use) Regulations 1998, regulation 36', url: 'https://www.legislation.gov.uk/uksi/1998/2451/regulation/36' },
        { name: 'HSE: gas safety for landlords and letting agents', url: 'https://www.hse.gov.uk/gas/domestic/faqlandlord.htm' },
        { name: 'HSE: gas safety check records', url: 'https://www.hse.gov.uk/gas/landlords/gassaferecord.htm' },
      ]}
      next={{ name: 'Landlord gas safety rules: checks, deadlines and access', path: '/guides/landlord-gas-safety-rules' }}
    >
      <Section title="What the record must include">
        <p>Regulation 36 sets the minimum. The record has to show:</p>
        <List items={[
          'the date of the check',
          'the address of the property',
          'the name and address of the landlord, or their agent',
          'a description of each appliance or flue checked, and where it is',
          'any safety defect found',
          'any remedial action taken',
          'confirmation that the required safety checks were carried out',
          'the name and signature of the person who did the check',
          'their Gas Safe registration number, or their employer’s',
        ]} />
      </Section>
      <Section title="Who can issue one">
        <p>
          Only a Gas Safe registered engineer can carry out the check and complete the
          record. The landlord does not have to sign it.
        </p>
      </Section>
      <Section title="Who gets a copy, and when">
        <List items={[
          'Existing tenants: within 28 days of the check.',
          'New tenants: before they move in.',
          'Stays of 28 days or less: the record can be clearly displayed in the property instead.',
        ]} />
      </Section>
      <Section title="How long to keep it">
        <p>
          Keep each record until two further checks have been done, which usually means at
          least two years. If an appliance is removed, keep its last record for two years
          from the date of that check.
        </p>
      </Section>
      <Section title="What if an appliance fails?">
        <p>
          The engineer still completes the record, and it must state the defect and any
          action taken. The landlord must then get the fault put right promptly. The
          record should not be held back until the repair is finished.
        </p>
      </Section>
    </GuideLayout>
  )
}

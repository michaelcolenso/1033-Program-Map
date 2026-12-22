import { ExternalLink, X } from 'lucide-react';
import type { NationalSummary } from '../../shared/types.js';
import { formatCompactCurrency, formatNumber, formatPercent } from '../lib/format.js';

interface AboutModalProps {
  open: boolean;
  summary: NationalSummary | null;
  onClose: () => void;
}

export function AboutModal({ open, summary, onClose }: AboutModalProps) {
  if (!open) return null;

  const audit = summary?.crosswalkAudit;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="about-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="about-modal">
        <div className="drawer-title-row">
          <div>
            <div className="drawer-kicker">Methodology &amp; Provenance (v3)</div>
            <h2 id="about-modal-title">About the 1033 Program Map &amp; Agency Atlas</h2>
          </div>
          <button
            id="btn-close-about"
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close about dialog"
          >
            <X size={16} />
          </button>
        </div>

        <p>
          Authorized under Section 1033 of the FY1997 National Defense Authorization Act, the{' '}
          <strong>Defense Logistics Agency (DLA) LESO 1033 Program</strong> transfers excess
          Department of Defense property to participating federal, state, and local law enforcement
          agencies across the United States and its territories.
        </p>

        <p>
          This v3 edition pairs official{' '}
          <strong>September 30, 2026 DLA LESO Public Information</strong> workbooks (
          <strong>68,729 active property rows</strong> — 68,665 state/local and 64 federal — across{' '}
          <strong>4,567 agencies holding listed property</strong> totaling{' '}
          <strong>$1.584B</strong> in active Original Acquisition Value, plus{' '}
          <strong>4,412 Q4 FY26 shipments &amp; cancellations</strong>) with{' '}
          <strong>2025 U.S. Census</strong> county population &amp; housing-unit estimates — while
          preserving the historical <strong>2006–2014 NYT Upshot</strong> cumulative transfer
          dataset (<strong>$1,407,347,019.78</strong>) as a switchable comparison lens.
        </p>

        <div className="section-heading" style={{ marginBottom: 0 }}>
          Data Representation &amp; Civic Watchdog Notes
        </div>
        <ul className="about-list">
          <li>
            <strong>Original Acquisition Value (OAV) Pricing:</strong> DLA workbooks report{' '}
            <code>Acquisition Value</code> per unit; each line&apos;s value equals{' '}
            <code>Quantity × Unit Acquisition Value</code> at original military procurement price
            when new, not depreciated resale value.
          </li>
          <li>
            <strong>Statewide &amp; Federal Jurisdiction Separation:</strong>{' '}
            {audit ? (
              <>
                Out of <strong>{formatNumber(audit.localAgencies)}</strong> local agencies (city
                police, county sheriffs, campus, tribal, task forces),{' '}
                <strong>{formatNumber(audit.localMatched)}</strong> (
                <strong>{formatPercent(audit.localMatchRate, 2)}</strong>) are assigned to a county using
                2025 Census Gazetteer place/township crosswalks and reviewed overrides. That
                percentage is the share of local agencies assigned to a county, not a measured
                accuracy rate.{' '}
                <strong>{formatNumber(audit.statewideCount)} statewide patrols/agencies</strong> (
                <strong>{formatCompactCurrency(audit.statewideCost)}</strong>) and{' '}
                <strong>{formatNumber(audit.federalCount)} federal agencies</strong> (
                <strong>{formatCompactCurrency(audit.federalCost)}</strong>) are reported
                separately and are not included in any county&apos;s total. Federal figures cover Q4
                FY26 acquisitions only, while state and local figures cover all listed holdings as of
                September 30, 2026.
              </>
            ) : (
              <>
                Statewide and federal agencies are reported separately and are not included in any
                county&apos;s total. Federal figures cover Q4 FY26 acquisitions only, while state and
                local figures cover all listed holdings as of September 30, 2026.
              </>
            )}
          </li>
          <li>
            <strong>DEMIL Control Tiers &amp; Surviving-Inventory Timeline:</strong> Using 4-digit
            Federal Supply Class (FSC) and DLA DEMIL codes (<code>D</code> destruction-required,{' '}
            <code>C</code> key-parts demil, <code>F</code> special instructions, <code>Q</code>{' '}
            commerce control, <code>E</code>/<code>A</code>), users can isolate DEMIL-controlled
            holdings and filter by ship date against executive orders (<code>EO 13688</code>,{' '}
            <code>EO 13809</code>, <code>FY21 NDAA / EO 14074</code>, <code>EO 14148/14288</code>).
            The timeline shows surviving inventory by ship date; returned or expired items are not
            included.
          </li>
          <li>
            <strong>2025 U.S. Census Housing Units &amp; Ammunition Note:</strong> County
            denominators come from Census 2025 Vintage county population and housing-unit estimates
            (<code>CO-EST2025-HU</code>, which includes vacant and seasonal units; legacy 2010
            fallback retained for Connecticut&apos;s pre-2022 county boundaries). DLA&apos;s separate
            public link for small-arms ammunition (<code>FY25PublicDataAmmoTransferred.xlsx</code>)
            is not currently published in a downloadable format on dla.mil and is excluded from this
            build.
          </li>
        </ul>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8 }}>
          <a
            href="https://www.dla.mil/Disposition-Services/Offers/Law-Enforcement/Public-Information/"
            target="_blank"
            rel="noreferrer"
            className="btn-compact"
          >
            <span>DLA LESO Public Data</span>
            <ExternalLink size={13} />
          </a>
          <button type="button" className="btn-compact primary" onClick={onClose}>
            Back to Atlas
          </button>
        </div>
      </div>
    </div>
  );
}

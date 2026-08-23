import React from 'react';
import { formatUSD } from '../utils.js';

/**
 * All three pairwise comparisons.
 *
 * Showing all three is the point of the product. Comparing only the trial balance against
 * the bank is a two-way reconciliation, and it is blind to an error living entirely
 * inside the agency's own records — a receipt banked and journalled but never posted to a
 * file, for instance.
 */

const PAIRS = [
  { key: 'trialVsBook', label: '1 VS 2' },
  { key: 'trialVsBank', label: '1 VS 3' },
  { key: 'bookVsBank', label: '2 VS 3' },
];

export default function ComparisonGrid({ comparisons }) {
  return (
    <section className="box">
      <div className="bt">THREE-WAY COMPARISON — ALL THREE, NOT TWO</div>
      <div className="cmp">
        {PAIRS.map(({ key, label }) => {
          const { agree, difference } = comparisons[key];
          return (
            <div key={key} className={`cb ${agree ? 'ok' : 'no'}`}>
              <div className="cbl">{label}</div>
              <div className="cbv">{agree ? 'agree' : formatUSD(Math.abs(difference))}</div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

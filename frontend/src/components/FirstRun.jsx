import React from 'react';

/**
 * What a brand new customer sees.
 *
 * With no accounts there is nothing to reconcile, nothing to list and nothing to compare —
 * so the screen has one job: explain what the app wants and give one way to start. Landing a
 * new customer on an empty sidebar and a blank panel is how software gets abandoned in the
 * first five minutes.
 *
 * The three steps are the real sequence, not marketing. They set the expectation that this
 * asks for two figures from the agency's own records and works the rest out.
 */
export default function FirstRun({ onAdd }) {
  return (
    <div className="firstrun">
      <div className="firstrun-card">
        <p className="firstrun-eyebrow">GETTING STARTED</p>
        <h2>Add your first escrow account.</h2>
        <p className="firstrun-lead">
          An escrow account is a bank account where you hold clients&rsquo; money until their
          closing. SmartRecon checks that what the bank holds, what your files say you owe, and
          what your journals record all agree — the three-way reconciliation your state
          requires.
        </p>

        <ol className="firstrun-steps">
          <li>
            <span className="fs-n">1</span>
            <div>
              <strong>Add the account</strong>
              <p>The bank and the last four digits of the account number. Nothing more.</p>
            </div>
          </li>
          <li>
            <span className="fs-n">2</span>
            <div>
              <strong>Add your open client files</strong>
              <p>
                One per client whose money you hold. Their total becomes your escrow trial
                balance, so you never type it — and a file that goes negative gets caught.
              </p>
            </div>
          </li>
          <li>
            <span className="fs-n">3</span>
            <div>
              <strong>Reconcile</strong>
              <p>
                Answer a few questions about your journals and the bank statement. SmartRecon
                compares all three balances and explains any difference.
              </p>
            </div>
          </li>
        </ol>

        <button type="button" className="btn pri" onClick={onAdd}>
          Add an escrow account
        </button>
      </div>
    </div>
  );
}

'use strict';
module.exports=function publicCopy(page){
 return page.replace(/<a\b[^>]*href="https:\/\/github\.com\/fervent7\/[^"]*"[^>]*>[\s\S]*?<\/a>/g,
  '<a href="methods.html">Read our research methods</a>')
 .replace(/The Personal BSC Auto-Trader[^.<]*\.?/g,'')
 .replace('Inspect wallet relationships, liquidity and token history with the source, scope and observation time alongside each finding.',
  'Compare holder counts in your browser and learn how to assess wallet relationships, pool liquidity and token risk.')
 .replace('Research Terminal</strong>','Holder worksheet</strong>')
 .replace('Open the evidence contract and integration notes.','Read the local comparison schema and example.')
 .replace('Review how research rules evaluate saved evidence.','Explore planned conditions for research alerts.')
 .replace('Review-only milestones checked 24 November 2026. Passing tests do not establish deployed or live service coverage.',
  'The worksheet runs locally. Hosted research features remain in development.')
 .replace('This redesign still needs its own hosted verification.','Mobile checks use browser emulation. Physical device review is still pending.')
 .replace('Review implementation: choose an exact token and pool, load saved history, then select two original observation times.',
  'Compare observations for the same token and pool at two documented times.')
 .replace('Review implementation · market data only','Research method')
 .replace('Review provider-reported reserves, liquidity and volume with the source shown in the Research Terminal.',
  'Check each source and observation time. A reported USD value and a finalized token reserve measure different things.')
 .replace(/href="research.html">(?:Open Pool evidence|Inspect a token and pool) →/g,
  'href="methods.html#liquidity">Read the liquidity method →')
 .replace('Automation and developer foundations','Token intelligence and Passport examples')
 .replace('Build research rules around verified observations, timestamps and clear evidence requirements.',
  'Explore the evidence required for planned research services. The interactive Passport uses synthetic data.')
 .replace('Open Saved holder evidence →','Compare your own counts →')
 .replace('Conditional research workflows is research-only. It has no trading execution.','Research workflows cannot execute trades.')
 .replace('Return to the Research Terminal','Open the holder worksheet')
 .replace('AUTOMATION STUDIO · REVIEW DRY-RUN','RESEARCH AUTOMATION · IN DEVELOPMENT')
 .replace('Review implementation: saved Solana transfer links with original transaction evidence. Fresh multi-chain collection and hosted acceptance remain pending.',
  'Internal Solana tests linked transfers to transaction records. Public wallet analysis remains in development.')
 .replaceAll('Open the research entry','Open the holder worksheet')
 .replaceAll('Inspect the research entry','Open the holder worksheet')
 .replaceAll('Open token research','Open the holder worksheet')
 .replaceAll('Open current research interfaces and evidence limits','Compare holder counts')
 .replaceAll('Inspect the research evidence interface','Compare holder counts')
 .replaceAll('Review evidence states','Compare holder counts')
 .replace('Automation Studio evaluates saved evidence in a review dry run.', 'Internal tests evaluate saved evidence. Public rule evaluation is in development.')
 .replace(/(<section id="support"[^>]*>[\s\S]*?<\/section>)\s*(<section class="wrap page-intro"><h1>Community<\/h1>[\s\S]*?<\/section>)/,'$2$1')
 .replace('<button type="button" disabled aria-describedby="enquiry-boundary">Investor enquiries unavailable</button>','')
 .replace('This is a research preview, not a notification, security clearance, financial recommendation or trading permit. Durable alert delivery/restart acceptance remains outstanding.',
  'A research alert would document its evidence and time window. It would never authorize a trade.')
 .replace('<section class="page-note"><h2>Rule evaluation is in development</h2>',
  '<div class="module-grid"><article><h2>Choose a scope</h2><p>Identify the chain, token and pool. Keep observations from different pools separate.</p></article><article><h2>Define a condition</h2><p>For example, compare holder counts over consecutive intervals using the same counting method.</p></article><article><h2>Check coverage</h2><p>Missing or expired observations leave the result unknown. A failed lookup cannot establish a zero balance.</p></article></div><section class="page-note"><h2>Rule evaluation is in development</h2>')
 .replaceAll('>Operational<','>Community channel<');
};

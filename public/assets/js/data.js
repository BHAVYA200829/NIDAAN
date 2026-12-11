/* ============================================================
   NIDAAN - knowledge base (conditions + assistant topics)
   Plain data. No DOM, no network calls. Safe to edit.
   ============================================================ */
(function(){
'use strict';

function clamp(v,a,b){ return Math.min(b, Math.max(a, v)); }
function band(v,lo,hi){ return clamp((v-lo)/((hi-lo)||1e-6), 0, 1); }
function pct(v){ return Math.round(v*100)+'%'; }

/* ============================================================
   4. condition knowledge base
   ============================================================ */
var CONDS = (window.NIDAAN_CATALOGUE || { CONDS: [] }).CONDS;

var SYMPTOMS = [
  ['itch','itching'],['pain','pain'],['fever','fever'],['fatigue','fatigue'],
  ['scaling','scaling / flakes'],['darkpatch','dark patches'],['burning','burning'],
  ['swelling','swelling'],['discharge','discharge'],['spreading','spreading fast']
];

var KB = [
{
  keys:['fever','temperature','bukhar','chills'],
  t:'Fever — what matters',
  b:'<p>Fever is a response, not a disease. The useful questions are: how high, how long, and what comes with it.</p>'
   +'<ul><li><strong>Under 39 °C, under 3 days, drinking and alert</strong> — fluids, rest, paracetamol as per the label, watch.</li>'
   +'<li><strong>39 °C+ or more than 3 days</strong> — get examined. In India, dengue, malaria, typhoid and urinary infection are the usual suspects and each needs a different test.</li>'
   +'<li><strong>Do not</strong> take antibiotics for a fever on your own. Most fevers are viral and antibiotics do nothing except drive resistance.</li></ul>'
   +'<p><em>Red flags: stiff neck, rash that does not fade under pressure, drowsiness, fits, breathlessness, very little urine. Emergency — 108.</em></p>'
},
{
  keys:['cough','cold','sore throat','sneez','runny nose','throat'],
  t:'Cough and cold',
  b:'<p>Most upper-respiratory infections are viral and settle in 7–10 days. A cough can linger 2–3 weeks after the infection clears.</p>'
   +'<ul><li>Warm fluids, steam, honey with warm water (not for infants under 1 year), saline nasal rinse.</li>'
   +'<li>Paracetamol or an anti-inflammatory for throat pain and fever, per label.</li>'
   +'<li>Antibiotics and codeine cough syrups are not routine — codeine is not for children.</li></ul>'
   +'<p><em>See a doctor: cough over 3 weeks (screen for TB), blood in sputum, breathlessness, chest pain, fever above 39 °C, or weight loss.</em></p>'
},
{
  keys:['headache','migraine','head pain','sir dard'],
  t:'Headache — the useful split',
  b:'<p>Most headaches are tension-type: both sides, band-like, mild-moderate, no vomiting. Migraine is usually one-sided, throbbing, with nausea or light sensitivity.</p>'
   +'<ul><li>Sleep, hydration, regular meals and screen breaks do more than painkillers used repeatedly.</li>'
   +'<li>Painkiller overuse (more than 10–15 days a month) itself causes daily headache — a common trap.</li>'
   +'<li>Keep a 2-week diary of timing, triggers and sleep before your appointment.</li></ul>'
   +'<p><em>Emergency: the worst headache of your life, headache with fever and neck stiffness, weakness on one side, slurred speech, confusion, or headache after a head injury.</em></p>'
},
{
  keys:['chest pain','heart attack','chest tight','pressure in chest'],
  t:'Chest pain — treat it as urgent',
  b:'<p>Chest pain is the one symptom not to reason about at home. Heart attacks often feel like pressure, heaviness or squeezing — not always "pain" — and can spread to the jaw, left arm, back or stomach, with sweating or breathlessness.</p>'
   +'<ul><li><strong>Call 108 now</strong> if it is crushing, lasts more than a few minutes, or comes with sweating, nausea or breathlessness.</li>'
   +'<li>Stop activity, sit down, loosen clothing. Do not drive yourself.</li>'
   +'<li>Do not take someone else\'s heart medicine or "try" an aspirin dose without medical direction.</li></ul>'
   +'<p><em>Women, older adults and people with diabetes can have atypical presentations — breathlessness, fatigue, indigestion-like discomfort.</em></p>'
},
{
  keys:['breathless','shortness of breath','saans','wheez','asthma'],
  t:'Breathlessness',
  b:'<p>Sudden breathlessness at rest, or inability to complete a sentence, is an emergency. Gradual breathlessness on effort needs a work-up: anaemia, asthma, heart failure, thyroid, deconditioning.</p>'
   +'<ul><li>Sit upright, loosen tight clothing, use your prescribed inhaler if you have one.</li>'
   +'<li>Note the pattern — night-time, exercise, dust, seasonal — it narrows the cause fast.</li>'
   +'<li>Get haemoglobin and SpO₂ checked; both are quick and cheap.</li></ul>'
   +'<p><em>Emergency: blue lips, SpO₂ under 92%, chest pain, coughing blood, swelling of face or throat.</em></p>'
},
{
  keys:['stomach','abdomen','diarrhoea','loose motion','vomit','nausea','food poisoning','gas','acidity','pait'],
  t:'Stomach upset, vomiting and diarrhoea',
  b:'<p>Most acute gastroenteritis is self-limiting in 2–3 days. Rehydration is the treatment; everything else is comfort.</p>'
   +'<ul><li>ORS (oral rehydration salts) sip by sip — not just water, and not sugary drinks. Zinc helps children.</li>'
   +'<li>Eat light when hungry: rice, curd, banana, khichdi. Do not force fasting.</li>'
   +'<li>Avoid anti-motility drugs if there is fever or blood in stool.</li>'
   +'<li>Acidity/reflux: smaller meals, no late dinners, raise the head of the bed.</li></ul>'
   +'<p><em>See a doctor: blood in stool, high fever, severe pain in one spot, no urine for 8+ hours, vomiting everything, or diarrhoea over 5 days.</em></p>'
},
{
  keys:['urine','urinary','burning while pass','uti','frequent urination','kidney'],
  t:'Burning or frequent urination',
  b:'<p>Burning, urgency and passing small amounts often point to a urinary tract infection — far more common in women. It needs a urine test, not guesswork.</p>'
   +'<ul><li>Drink plenty of water; do not hold urine.</li>'
   +'<li>Get a urine routine and culture before starting antibiotics if you can — it tells you which drug will work.</li>'
   +'<li>Back or flank pain with fever suggests the infection has reached the kidney: same-day review.</li></ul>'
   +'<p><em>Red flags: fever with flank pain, blood in urine, vomiting, pregnancy, diabetes, or symptoms in a child or older adult.</em></p>'
},
{
  keys:['diabetes','sugar','blood sugar','hba1c','insulin'],
  t:'Diabetes — the numbers that matter',
  b:'<p>Diagnosis thresholds (venous plasma): fasting ≥126 mg/dL, or 2-hour post-load ≥200 mg/dL, or HbA1c ≥6.5%, or a random ≥200 with symptoms. Prediabetes sits at fasting 100–125 or HbA1c 5.7–6.4%.</p>'
   +'<ul><li>Lifestyle first: 150 min/week activity, weight loss of 5–7%, less refined carbohydrate, more fibre and protein.</li>'
   +'<li>Annual checks: HbA1c, kidney function, urine albumin, eye exam, foot exam, lipids, BP.</li>'
   +'<li>Do not adjust insulin or tablets based on a single home reading — patterns over a week matter.</li></ul>'
   +'<p><em>Emergency: very high sugar with vomiting, deep rapid breathing, fruity breath or drowsiness (DKA). Low sugar with sweating, tremor, confusion — take fast sugar immediately.</em></p>'
},
{
  keys:['blood pressure','bp','hypertension','high bp'],
  t:'Blood pressure',
  b:'<p>One reading proves nothing. Hypertension is diagnosed from repeated, properly measured readings: ≥140/90 mmHg in clinic, or ≥135/85 at home, on separate days.</p>'
   +'<ul><li>Sit quietly 5 minutes, back supported, arm at heart level, no coffee or cigarette for 30 minutes, correct cuff size.</li>'
   +'<li>Log readings twice a day for a week — that record is what a doctor treats.</li>'
   +'<li>Salt under 5 g/day, activity, weight, less alcohol, better sleep.</li>'
   +'<li>Never stop a prescribed BP medicine because readings improved — the medicine is why they improved.</li></ul>'
   +'<p><em>Urgent: BP above 180/120 with chest pain, breathlessness, severe headache, blurred vision or weakness — hospital now.</em></p>'
},
{
  keys:['thyroid','tsh','hypothyroid','hyperthyroid'],
  t:'Thyroid tests',
  b:'<p>TSH is the screening test; free T4 and antibodies explain it. A high TSH with low T4 is hypothyroidism; low TSH with high T4 is hyperthyroidism.</p>'
   +'<ul><li>Hypothyroid symptoms: fatigue, weight gain, cold intolerance, constipation, dry skin, heavy periods.</li>'
   +'<li>Hyperthyroid: weight loss despite eating, palpitations, heat intolerance, tremor, loose stools.</li>'
   +'<li>Pregnancy changes the ranges — use trimester-specific cut-offs.</li></ul>'
   +'<p><em>Get tested rather than guessing: thyroid tablets are dosed to your numbers, and over-replacement has its own risks.</em></p>'
},
{
  keys:['dengue','platelet','mosquito'],
  t:'Dengue',
  b:'<p>Dengue typically gives high fever, severe body and joint pain, headache behind the eyes, and sometimes a rash. The dangerous phase is usually as the fever starts to settle — days 4–6.</p>'
   +'<ul><li>Paracetamol only for pain and fever. <strong>Avoid ibuprofen, aspirin and other NSAIDs</strong> — bleeding risk.</li>'
   +'<li>Fluids steadily through the day; monitor urine output.</li>'
   +'<li>Get a CBC with platelet count if fever persists beyond 48 hours in an endemic area.</li></ul>'
   +'<p><em>Warning signs: bleeding gums or nose, black stools, severe abdominal pain, persistent vomiting, drowsiness, cold clammy skin — hospital immediately.</em></p>'
},
{
  keys:['malaria','chills and fever','typhoid'],
  t:'Malaria and typhoid',
  b:'<p>Both present as prolonged fever and both need a test, not a guess. Malaria classically gives cycles of chills then high fever with sweating; typhoid gives step-ladder fever, abdominal discomfort and poor appetite.</p>'
   +'<ul><li>Ask for a rapid malaria antigen test or smear, and a blood culture for typhoid.</li>'
   +'<li>Do not take antibiotics before the culture if you can avoid it — it hides the answer.</li>'
   +'<li>Both are treated with prescription drugs; self-medication drives relapse and resistance.</li></ul>'
   +'<p><em>Urgent: confusion, jaundice, very dark urine, breathlessness, or inability to keep fluids down.</em></p>'
},
{
  keys:['tb','tuberculosis','cough three weeks','weight loss'],
  t:'Tuberculosis screening',
  b:'<p>In India, a cough for more than 2 weeks with fever, night sweats, appetite loss or weight loss should be screened for TB — it is free in the public system.</p>'
   +'<ul><li>Tests: sputum for CBNAAT/GeneXpert, chest X-ray, and for extra-pulmonary disease an appropriate sample.</li>'
   +'<li>Treatment is a fixed multi-drug course (6 months or longer) — stopping early causes resistance, which is far harder to treat.</li>'
   +'<li>Household contacts should be screened; children under 5 may need preventive therapy.</li></ul>'
   +'<p><em>Do not buy anti-TB drugs privately without a diagnosis — the wrong regimen creates drug-resistant TB.</em></p>'
},
{
  keys:['period','menstrual','cramps','pcos','irregular period','pcod'],
  t:'Periods, cramps and PCOS',
  b:'<p>Painful periods (dysmenorrhoea) are common and treatable — heat, an anti-inflammatory taken early, and if it disrupts life, hormonal options from a doctor.</p>'
   +'<ul><li>PCOS is a clinical diagnosis: irregular cycles plus signs of excess androgen (acne, facial hair) and/or polycystic ovaries on scan — two of three.</li>'
   +'<li>Weight, activity and sleep meaningfully change PCOS symptoms.</li>'
   +'<li>Track cycles for 3 months; that record is the most useful thing you can bring.</li></ul>'
   +'<p><em>See a doctor: bleeding between periods or after sex, soaking a pad hourly, cycles shorter than 21 or longer than 35 days, or pain that is new and severe.</em></p>'
},
{
  keys:['pregnan','pregnancy','expecting'],
  t:'Pregnancy — when to call',
  b:'<p>Routine antenatal care is the single biggest lever. Register early, keep the scheduled visits, and take folic acid and iron as prescribed.</p>'
   +'<ul><li>Expected: nausea in the first trimester, fatigue, mild backache, Braxton-Hicks tightening.</li>'
   +'<li>Call immediately for bleeding, severe one-sided pain, reduced baby movement, severe headache with blurred vision, swelling of face or hands, fever, or fluid leaking.</li>'
   +'<li>Avoid self-prescribing anything, including herbal products; check every medicine with your obstetrician.</li></ul>'
   +'<p><em>India: register under JSY/PMSMA and keep your MCP card with you. Emergency — 108.</em></p>'
},
{
  keys:['anxiety','depress','mental','panic','stress','sleep','insomnia','tension'],
  t:'Stress, anxiety and sleep',
  b:'<p>Anxiety is a normal signal that has become too loud; depression is more than sadness — it is loss of interest and energy that lasts weeks. Both are treatable, and treatment works better when started early.</p>'
   +'<ul><li>Basics that measurably help: fixed sleep and wake times, daylight, 20–30 minutes of movement, less late-night scrolling, less alcohol.</li>'
   +'<li>Slow breathing (4 seconds in, 6 out, for 3 minutes) lowers arousal quickly — useful in a panic wave.</li>'
   +'<li>Talking therapy is first-line; medicines are an option, chosen with a professional.</li>'
   +'<li>India: Tele-MANAS 14416 gives free 24×7 mental-health support in multiple languages.</li></ul>'
   +'<p><em>If you are having thoughts of harming yourself, please call Tele-MANAS 14416 or KIRAN 1800-599-0019 now, and tell one person near you. You do not have to manage this alone.</em></p>'
},
{
  keys:['vaccine','vaccination','immunis','immuniz','tetanus','flu shot'],
  t:'Vaccination basics',
  b:'<p>Adults forget boosters. Worth checking: tetanus (every 10 years, or after a dirty wound), influenza (yearly for high-risk groups), hepatitis B (3 doses if not immune), HPV (for girls and boys before exposure), and pneumococcal vaccine for older adults or those with chronic disease.</p>'
   +'<ul><li>Children: follow the national immunisation schedule; keep the card safe.</li>'
   +'<li>Pregnancy: Td/Tdap, and in some regions additional vaccines — ask your obstetrician.</li>'
   +'<li>A mild fever after a vaccine is common and expected; anaphylaxis is rare and needs immediate care.</li></ul>'
},
{
  keys:['burn','cut','wound','bleeding','first aid','injury','sprain'],
  t:'First aid that actually helps',
  b:'<p><strong>Bleeding:</strong> press firmly with a clean cloth for 10 minutes without peeking; raise the limb.</p>'
   +'<ul><li><strong>Burn:</strong> cool under running water for 20 minutes, cover loosely. No ice, no toothpaste, no turmeric, no butter. Do not burst blisters.</li>'
   +'<li><strong>Sprain:</strong> protect, rest, ice 15 minutes at a time (wrapped, not directly on skin), compress, elevate.</li>'
   +'<li><strong>Wound:</strong> wash with clean running water, cover, check tetanus status. Deep, dirty, or bite wounds need a clinician.</li>'
   +'<li><strong>Snake bite:</strong> immobilise the limb below heart level, remove rings, get to hospital. Never cut, suck or tie a tight tourniquet.</li></ul>'
   +'<p><em>Large burns, uncontrolled bleeding, a wound with black skin, or any bite on the hand or face — hospital.</em></p>'
},
{
  keys:['nutrition','diet','weight loss','obesity','protein','vitamin','supplement','iron food'],
  t:'Food and weight, briefly',
  b:'<p>Weight change comes from a sustained small energy gap, not a heroic fortnight. Aim for 0.25–0.5 kg a week.</p>'
   +'<ul><li>Build each plate around protein (dal, paneer, egg, fish, curd, soya) plus vegetables, with whole grains in proportion.</li>'
   +'<li>Cut liquid sugar first — it is the easiest win. Then reduce refined flour and fried snacks.</li>'
   +'<li>Iron from plants absorbs better with vitamin C and worse with tea or coffee in the same hour.</li>'
   +'<li>Supplements: get a deficiency test before long-term use. Megadoses of fat-soluble vitamins are harmful.</li></ul>'
   +'<p><em>See a doctor for unexplained weight loss, or if you have diabetes, kidney or liver disease before starting any restrictive diet.</em></p>'
},
{
  keys:['scan','my result','my photo','findings','report','what does my'],
  t:'Reading your scan',
  b:'__SCAN__'
},
{
  keys:['emergency','108','ambulance','unconscious','fits','seizure','stroke'],
  t:'Emergency numbers and immediate steps',
  b:'<p><strong>India: 108</strong> for ambulance, <strong>112</strong> for the unified emergency line, <strong>14416</strong> for Tele-MANAS mental-health support.</p>'
   +'<ul><li><strong>Unconscious but breathing:</strong> recovery position on the side, monitor breathing, do not give food or water.</li>'
   +'<li><strong>Not breathing:</strong> start chest compressions — hard and fast in the centre of the chest, 100–120 per minute.</li>'
   +'<li><strong>Stroke signs (FAST):</strong> Face droop, Arm weakness, Speech change, Time to call. Note the time symptoms began — it decides treatment.</li>'
   +'<li><strong>Fits:</strong> clear the area, cushion the head, do not restrain or put anything in the mouth; time it and call if over 5 minutes.</li></ul>'
},
{
  keys:['medicine','tablet','antibiotic','paracetamol','dose','side effect','drug'],
  t:'Using medicines safely',
  b:'<p>Three rules that prevent most harm: right medicine, right dose, right duration.</p>'
   +'<ul><li><strong>Antibiotics</strong> only for bacterial infection, and complete the prescribed course. Never keep leftovers for "next time".</li>'
   +'<li><strong>Paracetamol</strong> is in many combination products — doubling up by accident is a real cause of liver injury. Count total daily intake across everything you take.</li>'
   +'<li><strong>NSAIDs</strong> (ibuprofen, diclofenac) with kidney disease, stomach ulcers, blood thinners or in dengue — avoid unless a doctor says otherwise.</li>'
   +'<li>Tell your doctor every supplement and herbal product you take; several interact meaningfully.</li></ul>'
   +'<p><em>This assistant will not give you a dose. Dosing depends on weight, age, kidney and liver function, and other medicines.</em></p>'
},
{
  keys:['skin','rash','itch','acne','eczema','pigment','hair fall','dandruff'],
  t:'Skin, hair and rash',
  b:'<p>For a rash, the shape and the distribution matter more than the colour: ring-shaped (fungal), flexural (eczema), silvery scale on elbows (psoriasis), central face flushing (rosacea), tiny blisters in a line (shingles).</p>'
   +'<ul><li>Use the scanner above for a pattern read, then have a clinician confirm — photos mislead easily.</li>'
   +'<li>Stop new soaps, cosmetics and detergents; use a fragrance-free moisturiser.</li>'
   +'<li>Do not apply steroid creams to a suspected fungal rash — it worsens it.</li>'
   +'<li>Hair fall: check ferritin, vitamin D, thyroid, and review recent illness or crash dieting.</li></ul>'
   +'<p><em>Urgent: a rash that does not fade under pressure, blistering, mucosal involvement, or rash with fever.</em></p>'
}
];

window.NIDAAN_DATA = { CONDS: CONDS, SYMPTOMS: SYMPTOMS, KB: KB };
})();

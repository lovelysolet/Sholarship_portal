// ============================================================
// states.js — States / UTs of India (English + Hindi names)
// `regions` lets rules target groups such as the North-East
// without listing every state in every rule.
// Works in the browser (window.NavStates) and in Node (require).
// ============================================================
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NavStates = api;
})(typeof self !== 'undefined' ? self : this, function () {
  var NE = ['ne-region'];
  var JK = ['jk-ladakh'];

  var STATES = [
    { code: 'andhra-pradesh', en: 'Andhra Pradesh', hi: 'आंध्र प्रदेश' },
    { code: 'arunachal-pradesh', en: 'Arunachal Pradesh', hi: 'अरुणाचल प्रदेश', regions: NE },
    { code: 'assam', en: 'Assam', hi: 'असम', regions: NE },
    { code: 'bihar', en: 'Bihar', hi: 'बिहार' },
    { code: 'chhattisgarh', en: 'Chhattisgarh', hi: 'छत्तीसगढ़' },
    { code: 'goa', en: 'Goa', hi: 'गोवा' },
    { code: 'gujarat', en: 'Gujarat', hi: 'गुजरात' },
    { code: 'haryana', en: 'Haryana', hi: 'हरियाणा' },
    { code: 'himachal-pradesh', en: 'Himachal Pradesh', hi: 'हिमाचल प्रदेश' },
    { code: 'jharkhand', en: 'Jharkhand', hi: 'झारखंड' },
    { code: 'karnataka', en: 'Karnataka', hi: 'कर्नाटक' },
    { code: 'kerala', en: 'Kerala', hi: 'केरल' },
    { code: 'madhya-pradesh', en: 'Madhya Pradesh', hi: 'मध्य प्रदेश' },
    { code: 'maharashtra', en: 'Maharashtra', hi: 'महाराष्ट्र' },
    { code: 'manipur', en: 'Manipur', hi: 'मणिपुर', regions: NE },
    { code: 'meghalaya', en: 'Meghalaya', hi: 'मेघालय', regions: NE },
    { code: 'mizoram', en: 'Mizoram', hi: 'मिज़ोरम', regions: NE },
    { code: 'nagaland', en: 'Nagaland', hi: 'नागालैंड', regions: NE },
    { code: 'odisha', en: 'Odisha', hi: 'ओडिशा' },
    { code: 'punjab', en: 'Punjab', hi: 'पंजाब' },
    { code: 'rajasthan', en: 'Rajasthan', hi: 'राजस्थान' },
    { code: 'sikkim', en: 'Sikkim', hi: 'सिक्किम', regions: NE },
    { code: 'tamil-nadu', en: 'Tamil Nadu', hi: 'तमिलनाडु' },
    { code: 'telangana', en: 'Telangana', hi: 'तेलंगाना' },
    { code: 'tripura', en: 'Tripura', hi: 'त्रिपुरा', regions: NE },
    { code: 'uttar-pradesh', en: 'Uttar Pradesh', hi: 'उत्तर प्रदेश' },
    { code: 'uttarakhand', en: 'Uttarakhand', hi: 'उत्तराखंड' },
    { code: 'west-bengal', en: 'West Bengal', hi: 'पश्चिम बंगाल' },
    // Union Territories
    { code: 'andaman-nicobar', en: 'Andaman & Nicobar Islands', hi: 'अंडमान और निकोबार द्वीपसमूह' },
    { code: 'chandigarh', en: 'Chandigarh', hi: 'चंडीगढ़' },
    { code: 'dnh-dd', en: 'Dadra & Nagar Haveli and Daman & Diu', hi: 'दादरा और नगर हवेली तथा दमन और दीव' },
    { code: 'delhi', en: 'Delhi', hi: 'दिल्ली' },
    { code: 'jammu-kashmir', en: 'Jammu & Kashmir', hi: 'जम्मू और कश्मीर', regions: JK },
    { code: 'ladakh', en: 'Ladakh', hi: 'लद्दाख', regions: JK },
    { code: 'lakshadweep', en: 'Lakshadweep', hi: 'लक्षद्वीप' },
    { code: 'puducherry', en: 'Puducherry', hi: 'पुदुच्चेरी' }
  ];

  function byCode(code) {
    for (var i = 0; i < STATES.length; i++) if (STATES[i].code === code) return STATES[i];
    return null;
  }

  /** Returns true when `code` is the given state or belongs to the given region. */
  function matches(code, target) {
    if (!code) return false;
    if (code === target) return true;
    var s = byCode(code);
    return !!(s && s.regions && s.regions.indexOf(target) !== -1);
  }

  return { STATES: STATES, byCode: byCode, matches: matches };
});

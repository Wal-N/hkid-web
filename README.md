# HKID Web

Generate sample Hong Kong identity card (HKID) details and check the details printed on a card in your browser. Sample generation and HKID number checks use [HKID Utilities](https://github.com/Wal-N/hkid).

[Open in English](https://wal-n.github.io/hkid-web/) · [開啟繁體中文版](https://wal-n.github.io/hkid-web/zh-hk/)

## Generate a sample

The **Generate** tab opens with a sample HKID number, Chinese and English names, and card details. Select any value to copy it, or select **Regenerate** for another sample. This sample is for testing only. The generated details may match those on someone’s real Hong Kong identity card.

**Generation history** saves each generated sample, including the sample created on page load. The English and Traditional Chinese pages share the same history in this browser. The list shows up to the 100 most recent samples. Open any entry to see its details, or download the full history as CSV or Excel. The Excel download preserves commercial codes and printed dates as text. Use **Clear all history** to remove the saved samples from this browser.

## Check card details

Open **Validate** and enter any available details under **Whole card**. The checker compares dates, card type and residence symbols. It checks `*` against ages 11–17 and `***` against ages 18 and over on this card’s registration date. You can enter a birth year or month/year if that is all the card shows. Enter registration years as printed. The checker shows the full year when the other dates identify it. [Immigration Department’s guide to card symbols](https://www.immd.gov.hk/eng/services/hkid/smartid.html)

The printed name limits are six characters in Chinese and 40 in English. The checker compares each four-digit commercial code to the Chinese character at the same position where the local reference has an entry. If the reference is incomplete and all known characters match, the result reports the code format and count. [Chinese name specification](https://www.digitalpolicy.gov.hk/en/our_work/data_governance/policies_standards/interoperability_framework/common_schemas/person_chinese_name/index.html) · [English name specification](https://www.digitalpolicy.gov.hk/en/our_work/data_governance/policies_standards/interoperability_framework/common_schemas/person_english_name/index.html)

The symbol field uses HKID Utilities to read the input, show its standard order and explain each symbol. For example, `nbz***a` appears as `***AZBN`.

The checker flags unusual combinations of a number prefix with the relevant birth date, birthplace or first registration month for review, even when you have entered only the prefix and six digits. A `B` symbol records an amendment to birth details. Issuance and the holder’s identity require separate verification. [Immigration Department reply on prefix allocation](https://accessinfo.hk/request/guan_yu_xiang_gang_shen_fen_zhen_2)

Under **Number only**, entering `A123456` in one field gives the calculated digit `3`. Choose **Enter separately** to enter the number body and printed check digit individually. Choose **Use full number** to return to one field.

## Privacy and usage statistics

The site checks card details and generates samples locally. Entered numbers, names, dates, other card details and check results stay in page memory. The generation history stays in this browser and is removed when you clear the site's browser data.

Google Analytics 4 (GA4) records a page view (`page_view`) when the page loads and a generation event (`hkid_generated`) each time a sample is created, including the automatic first sample. GA4 also receives browser information such as language and screen resolution. It may use cookies to estimate how many people visit. [How Google Analytics collects data](https://support.google.com/analytics/answer/11593727?hl=en)

The footer shows the estimated number of visitors and how many samples GA4 has counted. An hourly workflow updates the public totals on GitHub, and the footer loads the latest available totals when you open the page. Recent visits and generations may take longer to appear while GA4 processes them.

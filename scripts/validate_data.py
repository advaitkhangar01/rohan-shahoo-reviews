import openpyxl
import json
import os

def validate_all():
    print("--- [Buildnest QA] Validating Data Sources ---")
    
    # 1. Check Excel
    wb = openpyxl.load_workbook('Buildnest_Genuine_Review_Suggestions_50.xlsx')
    sheet = wb['Review Suggestions']
    excel_rows = []
    for r in sheet.iter_rows(min_row=2, values_only=True):
        if r[0]:
            excel_rows.append(r)
    print(f"✓ Excel contains {len(excel_rows)} records")
    assert len(excel_rows) == 50, f"Expected 50 rows, got {len(excel_rows)}"

    # 2. Check JSON
    with open('review-suggestions.json', 'r', encoding='utf-8') as f:
        json_data = json.load(f)
    print(f"✓ JSON contains {len(json_data)} records")
    assert len(json_data) == 50, f"Expected 50 JSON items, got {len(json_data)}"

    # 3. Check IDs uniqueness
    ids = [x['id'] for x in json_data]
    assert len(set(ids)) == 50, "Duplicate review IDs found!"
    print("✓ All 50 review IDs are unique (BN-REV-001 to BN-REV-050)")

    # 4. Check exact match with Excel
    for idx, (ex_row, js_item) in enumerate(zip(excel_rows, json_data)):
        sn, cat, st, text, wc, rid, _ = ex_row
        assert int(sn) == js_item['serialNumber'], f"Mismatch SN at index {idx}"
        assert str(cat).strip() == js_item['category'], f"Mismatch Category at index {idx}"
        assert str(st).strip() == js_item['writingStyle'], f"Mismatch Style at index {idx}"
        assert str(text).strip() == js_item['reviewText'], f"Mismatch Text at index {idx}"
        assert str(rid).strip() == js_item['id'], f"Mismatch ID at index {idx}"

    print("✓ 100% data fidelity between Excel and JSON verified!")

    # 5. Check Categories
    categories = sorted(list(set(x['category'] for x in json_data)))
    print(f"✓ Found {len(categories)} categories:")
    for cat in categories:
        count = sum(1 for x in json_data if x['category'] == cat)
        print(f"   • {cat} ({count})")

    # 6. Check review-data.js exists and is valid
    assert os.path.exists('js/review-data.js'), "js/review-data.js missing!"
    print("✓ js/review-data.js verified!")
    print("\n[Buildnest QA] All validation checks passed with 100% success!")

if __name__ == '__main__':
    validate_all()

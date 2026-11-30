import json

def generate_seed():
    with open('review-suggestions.json', 'r', encoding='utf-8') as f:
        items = json.load(f)

    lines = [
        '-- ==============================================================================',
        '-- Buildnest Review Suggestions Seed SQL',
        '-- Source: Buildnest_Genuine_Review_Suggestions_50.xlsx',
        '-- Total records: 50',
        '-- ==============================================================================',
        '',
        'INSERT INTO review_suggestions (review_code, serial_number, category, writing_style, review_text, word_count, is_used) VALUES'
    ]
    
    values = []
    for item in items:
        rid = item['id'].replace("'", "''")
        sn = item['serialNumber']
        cat = item['category'].replace("'", "''")
        style = item['writingStyle'].replace("'", "''")
        text = item['reviewText'].replace("'", "''")
        wc = item['wordCount']
        values.append(f"('{rid}', {sn}, '{cat}', '{style}', '{text}', {wc}, FALSE)")
    
    lines.append(',\n'.join(values))
    lines.append('ON CONFLICT (review_code) DO NOTHING;')
    lines.append('')

    with open('database/seed.sql', 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines))
    print(f"[Buildnest] Generated database/seed.sql with {len(items)} records.")

if __name__ == '__main__':
    generate_seed()

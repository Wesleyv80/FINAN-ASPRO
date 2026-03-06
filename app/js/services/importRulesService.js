import { dbGetAll, dbGet, dbAdd, dbPut, dbDelete } from '../db/database.js';

export const importRulesService = {
  async getAll() {
    return dbGetAll('import_rules');
  },

  async getById(id) {
    return dbGet('import_rules', id);
  },

  async create(data) {
    return dbAdd('import_rules', { 
      ...data, 
      created_at: new Date().toISOString() 
    });
  },

  async update(data) {
    return dbPut('import_rules', data);
  },

  async delete(id) {
    return dbDelete('import_rules', id);
  },

  /**
   * Applies all existing rules to an array of parsed transactions from OFX/CSV.
   * This modifies the input array objects directly.
   */
  async applyRules(importedTxns) {
    const rules = await this.getAll();
    if (rules.length === 0) return importedTxns;

    for (const t of importedTxns) {
      if (!t.description && !t.raw_memo) continue;
      
      const fullText = (t.raw_memo || '') + ' ' + (t.description || '');
      const lowerText = fullText.toLowerCase();

      // Find matching rule (we take the first one that matches)
      const matchedRule = rules.find(r => {
        const cond = (r.condition || '').toLowerCase();
        if (!cond) return false;
        if (r.match_type === 'exact') return lowerText === cond;
        return lowerText.includes(cond);
      });

      if (matchedRule) {
        // Tag to let the UI know a rule was applied
        t.rule_applied = true;

        switch (matchedRule.action) {
          case 'ignore':
            t.skip_import = true;
            break;
            
          case 'clean_text':
            t.description = matchedRule.new_name || t.description;
            if (matchedRule.category_id) t.category_id = matchedRule.category_id;
            break;
            
          case 'categorize':
            if (matchedRule.category_id) t.category_id = matchedRule.category_id;
            break;
            
          case 'card_statement':
            // Tag internally so the UI can redirect it to creditCardsService.payStatement
            t.is_card_payment = true;
            if (matchedRule.credit_card_id) t.target_credit_card_id = matchedRule.credit_card_id;
            if (matchedRule.new_name) t.description = matchedRule.new_name;
            break;
        }
      }
    }

    return importedTxns;
  }
};

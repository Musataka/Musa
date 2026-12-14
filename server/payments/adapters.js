/**
 * Payment abstraction layer.
 *
 * Every method is an adapter with the same shape, so a real provider
 * (bank, mobile money aggregator, card gateway) can be added later without
 * touching order code. All adapters shipped here are DEVELOPMENT adapters:
 * no money moves and nothing is production ready.
 */

const adapters = {
  cash: {
    id: 'cash',
    label_ha: 'Kuɗi a hannu (lokacin isarwa)',
    label_fr: 'Espèces à la livraison',
    demo: true,
    requiresReference: false,
    confirmOnInit: false,
    note_ha: 'Ana biya lokacin da aka isar da kaya.',
    note_fr: 'Paiement à la réception de la commande.'
  },
  bank_transfer: {
    id: 'bank_transfer',
    label_ha: 'Canja wurin banki',
    label_fr: 'Virement bancaire',
    demo: true,
    requiresReference: true,
    confirmOnInit: false,
    note_ha: 'Bayan ka yi canja wuri, saka lambar reference. Admin zai tabbatar.',
    note_fr: 'Après le virement, saisissez la référence. Un administrateur validera.'
  },
  mobile_money: {
    id: 'mobile_money',
    label_ha: 'Kuɗin waya (demo)',
    label_fr: 'Mobile money (démo)',
    demo: true,
    requiresReference: false,
    confirmOnInit: true,
    note_ha: 'Demo payment — ba don production ba.',
    note_fr: 'Paiement de démonstration — pas pour la production.'
  },
  card: {
    id: 'card',
    label_ha: 'Katin banki (demo)',
    label_fr: 'Carte bancaire (démo)',
    demo: true,
    requiresReference: false,
    confirmOnInit: true,
    note_ha: 'Demo payment — ba don production ba.',
    note_fr: 'Paiement de démonstration — pas pour la production.'
  }
}

export const listAdapters = () =>
  Object.values(adapters).map(({ id, label_ha, label_fr, demo, requiresReference, note_ha, note_fr }) => ({
    id, label_ha, label_fr, demo, requiresReference, note_ha, note_fr
  }))

export const getAdapter = (id) => adapters[id] || null

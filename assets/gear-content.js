// Words and photos for the gear shelf, keyed by Square variation id. Prices and names come from Square. Photos are AeroPress's own product shots (aeropress.com.au).
window.WANDER_GEAR = {
  BQ2BAMANFA6D5WA2IE7L37CU: {
    review: 'aeropress',
    photos: [['/assets/gear/aeropress-studio.webp', 'AeroPress Original brewing into a glass mug'], ['/assets/gear/aeropress-press.webp', 'Hands pressing coffee through the AeroPress'], ['/assets/gear/aeropress-pour.webp', 'Lifting the AeroPress off a full glass mug'], ['/assets/gear/aeropress-box.webp', 'What is included: AeroPress, paper filters, scoop and stirrer']],
    intro: 'This is the AeroPress I brew with at home. It works really, really well and it\'s super low effort, even on your groggiest morning.',
    sections: [
      ['Why I love it', ['Coffee goes in, water goes in, you let it sit like a little hot tub, then you plunge. It costs a tiny fraction of an espresso machine and makes a cup I genuinely look forward to.']],
      ['How I use it', ['I use less water than most recipes, a bit cooler than straight off the boil, and let it sit. You get a syrupy cup with the full flavour of your beans.'],
        ['Add 18 g of coffee.', 'Pour in 90 g of water that has cooled a little off the boil.', 'Leave it to sit for 2 minutes.', 'Give it a shake, then leave it for another 30 seconds.', 'Plunge slowly into your mug.']],
      ["What's in the box", [], ['AeroPress chamber and plunger', 'Filter cap', 'Paper filters', 'Stirrer', 'Coffee scoop']]
    ]
  },
  SNYBJJHCRTUOD4SDYL4JVYYK: { addon: true, pitch: 'Skip the paper: add a filter you can reuse' }
};
// Clothes, keyed by the Square item's name. Pictures are Printify's previews of our design. Sizes, in cm: tops from Printify's own size charts, sweatpants from Gildan's 18200 spec sheet.
window.WANDER_MERCH = (() => {
  const care = ['Wash and care', ['Wash it cold and inside out, and dry it on the line. Keep the iron off the print.']];
  const back = ['Delivery and returns', ['Printed just for you in Brisbane, then posted to your door. Allow 2 to 3 weeks. I\'ll email you the tracking.', 'Because each one is made to order, I can\'t swap a size or take it back if you change your mind, so check the sizes above. If it turns up faulty or wrong, tell me and I\'ll make it right with a new one or your money back.']];
  const over = ['Delivery and returns', ['Printed just for you overseas, so it comes in its own parcel and can take longer than 3 weeks. I\'ll email you the tracking.', back[1][1]]];
  const flat = 'Laid flat, give or take 4 cm. The easy way: measure one you already love and match it.';
  return {
    'Wander Crew': {
      photos: [['/assets/gear/crew-back.webp', 'Back of the forest green Wander crew: a big Wander logo with Come find us out there under it'], ['/assets/gear/crew-front.webp', 'Front of the forest green Wander crew with a small Wander Coffee Co logo on the chest']],
      intro: 'Forest green, thick and soft. A small Wander on the chest and a big one on your back.',
      sections: [['Sizes', [flat], ['S: chest 51 cm, length 69 cm', 'M: chest 56 cm, length 71 cm', 'L: chest 61 cm, length 74 cm', 'XL: chest 66 cm, length 76 cm', '2XL: chest 71 cm, length 79 cm']],
        ['The details', ['Gildan heavy blend: half cotton, half polyester. Unisex.']], care, back]
    },
    'Wander Hoodie': {
      photos: [['/assets/gear/hoodie-back.webp', 'Back of the forest green Wander hoodie: a big Wander logo with Come find us out there under it'], ['/assets/gear/hoodie-front.webp', 'Front of the forest green Wander hoodie with a small Wander Coffee Co logo on the chest']],
      intro: 'The crew with a hood and a front pocket, for the cold mornings.',
      sections: [['Sizes', [flat], ['S: chest 51 cm, length 69 cm', 'M: chest 56 cm, length 71 cm', 'L: chest 61 cm, length 74 cm', 'XL: chest 66 cm, length 76 cm', '2XL: chest 71 cm, length 79 cm']],
        ['The details', ['Gildan heavy blend: half cotton, half polyester. Unisex.']], care, back]
    },
    'Wander Sweatpants': {
      photos: [['/assets/gear/sweatpants-front.webp', 'Sand coloured Wander sweatpants with a small forest green Wander Coffee Co logo on the leg']],
      intro: 'A warm sand colour with a small forest green Wander on the leg. Soft, with a drawcord and cuffs.',
      sections: [['Sizes', ['The waist is elastic: the first figure is the body it is made for.'], ['S: waist 61 to 66 cm, inseam 74 cm', 'M: waist 71 to 74 cm, inseam 75 cm', 'L: waist 76 to 79 cm, inseam 76 cm', 'XL: waist 81 to 84 cm, inseam 77 cm']],
        ['The details', ['Gildan heavy blend: half cotton, half polyester. Unisex.']], care, over]
    }
  };
})();

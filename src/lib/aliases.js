/*
 * Topic Autoplay — built-in alias groups.
 * Each group is a set of names that mean the same subject.
 * If your topic contains any of them, the others count as matches too.
 * Add your own per topic from the popup ("Also counts as").
 */
(function (root) {
  const ALIAS_GROUPS = [
    // Marvel
    ['iron man', 'ironman', 'tony stark'],
    ['spider man', 'spiderman', 'peter parker', 'spidey', 'miles morales'],
    ['captain america', 'steve rogers'],
    ['thor', 'god of thunder', 'thor odinson'],
    ['hulk', 'bruce banner'],
    ['black widow', 'natasha romanoff'],
    ['doctor strange', 'dr strange', 'stephen strange'],
    ['wolverine', 'hugh jackman wolverine'],
    ['deadpool', 'wade wilson'],
    ['thanos', 'mad titan'],
    ['loki', 'god of mischief'],
    ['venom', 'eddie brock'],
    ['scarlet witch', 'wanda maximoff', 'wanda'],
    ['black panther', 'tchalla', 'wakanda forever'],
    ['avengers', 'endgame', 'infinity war'],
    // DC
    ['batman', 'bruce wayne', 'dark knight'],
    ['superman', 'clark kent', 'man of steel'],
    ['joker', 'arthur fleck'],
    ['wonder woman', 'diana prince'],
    ['homelander', 'the boys homelander'],
    // Anime
    ['naruto', 'naruto uzumaki'],
    ['goku', 'son goku', 'kakarot'],
    ['vegeta', 'prince vegeta'],
    ['sasuke', 'sasuke uchiha'],
    ['itachi', 'itachi uchiha'],
    ['madara', 'madara uchiha'],
    ['gojo', 'satoru gojo', 'gojo satoru'],
    ['sukuna', 'ryomen sukuna'],
    ['luffy', 'monkey d luffy'],
    ['zoro', 'roronoa zoro'],
    ['levi', 'levi ackerman'],
    ['eren', 'eren yeager', 'eren jaeger'],
    ['tanjiro', 'tanjiro kamado'],
    // Film and TV
    ['john wick', 'baba yaga'],
    ['thomas shelby', 'tommy shelby', 'peaky blinders'],
    ['walter white', 'heisenberg'],
    ['jack sparrow', 'captain jack sparrow'],
    ['harry potter', 'hogwarts'],
    ['james bond', '007'],
    ['patrick bateman', 'american psycho'],
    ['rocky balboa', 'rocky'],
    // Sport
    ['cristiano ronaldo', 'ronaldo', 'cr7'],
    ['lionel messi', 'messi', 'leo messi'],
    ['neymar', 'neymar jr'],
    ['virat kohli', 'kohli', 'king kohli'],
    ['ms dhoni', 'dhoni', 'thala'],
    ['rohit sharma', 'hitman rohit'],
    ['lebron james', 'lebron', 'king james'],
    ['kobe bryant', 'kobe', 'black mamba'],
    ['conor mcgregor', 'mcgregor'],
    ['khabib', 'khabib nurmagomedov'],
    // Bollywood
    ['shah rukh khan', 'shahrukh khan', 'srk'],
    ['salman khan', 'sallu'],
    ['ranbir kapoor', 'ranbir'],
    ['prabhas', 'baahubali'],
    ['allu arjun', 'pushpa'],
  ];

  const api = { ALIAS_GROUPS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.TV = root.TV || {};
  root.TV.aliases = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

import type {traits} from '../../src/traits';
export type Hull = [key:string, name:string, template:string, choices?:string[]];
type Trait = typeof traits[number];
export type Fleet = { traits:[Trait,Trait], ships: Hull[], characters:string[], vessels:string[], platforms:string[] };
// Proof fittings only. Choices follow the left, core, right modular slots in order.
export const fleets: Record<string,Fleet> = {
  Alpha:{
    traits:['Trade','Science'],
    ships:[
      ['glass','Sound of Shattered Glass','opulence_freighter',['Navigation Bridge','Point-Defense','Fire Control Array','Asteroid Buster','Asteroid Buster','Aux Reactor','Barracks']],
      ['entropy','A Counterpoint to Entropy','schooner',['Effector Array','Resource Scanner','Field Extender']]
    ],
    characters:['Old Salt','Machinist','Fusor Specialist'],
    vessels:['Service Tugboat','Railgun Corvette','Light Tugboat'], platforms:['shield']
  },
  Beta:{
    traits:['Industry','Military'],
    ships:[['scarcity','Fabricated Scarcity','salvation_utility_vessel'],['letter','Letter to a Lost Friend','hierarchy_gunship',['Forward Effector','Twin Cannon','Barracks']]],
    characters:['Field Medic','Quartermaster','Gunner'],
    vessels:['Light Tugboat','Flak Corvette','Heavy Tugboat'], platforms:['gun']
  },
  Gamma:{
    traits:['Industry','Exploration'],
    ships:[['things','All the Little Things','providence_salvager',['Front Welders','Processing Bay']],['course','Advised Against This Course','contemplation_escort_vessel']],
    characters:['Geologist','Comms Specialist'],
    vessels:['Service Tugboat','Boarding Corvette'], platforms:['shield','gun']
  }
};

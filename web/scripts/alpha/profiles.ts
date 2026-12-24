import {cardCode,deckTypes,type DeckDocument,type Card} from '../../src/decks/model';

// The print copies and the saved deck share the same order and printed codes.
// Only new profiles receive new internal IDs. Existing artwork stays linked.
export function applyAlphaProfiles(doc:DeckDocument){
  function update(kind:'character'|'vessel'|'objective'|'overdrive',base:string,fields:Partial<Card['content']>){
    const deck=doc.decks[kind];
    const find=(title:string)=>deck.cards.find(c=>c.content.title.toUpperCase()===title.toUpperCase());
    const existing=find(fields.title||base);
    if(existing){Object.assign(existing.content,fields);return;}
    const source=find(base);
    if(!source)throw Error('Missing profile '+base);
    if(base==='Comms Officer'){Object.assign(source.content,fields);return;}
    deck.cards.push({id:crypto.randomUUID(),copies:1,artwork:{kind:'none'},
      content:{...source.content,traits:[],heading:'',body:'',points:'',...fields}});
  }
  update('character','Old Salt',{traits:['Military','Exploration'],command:3,heading:'Passive',body:'The Capital Ship cannot issue commands during Approach.'});
  update('character','Geologist',{heading:'Passive'});
  update('character','Fusor Specialist',{heading:'Passive'});
  update('character','Comms Officer',{title:'Comms Specialist',officer:false});
  update('character','Old Salt',{title:'Gunner',heading:'Passive',body:'The Capital Ship ignores the penalty for Selective Fire.',officer:false,medBay:false,tags:[],traits:['Military','Exploration']});
  for(const c of doc.decks.character.cards){
    if(['crew','officer','character'].includes(c.content.subtitle.toLowerCase()))c.content.subtitle=c.content.officer?'Officer':'Character';
  }
  update('vessel','Railgun Corvette',{title:'Boarding Corvette',points:'4',movementMin:2,movementMax:4,attackValue:3,attackMin:0,attackMax:2,chargeKeywords:'',heading:'Charge',body:'When charging, take 1 Crew from a friendly Capital Ship\nBoard 1 Crew within 1 DU'});
  update('vessel','Light Tugboat',{title:'Gun Platform',subtitle:'Platform',points:'4',attackValue:4,attackMax:3,keywords:'Double Shot'});
  update('vessel','Light Tugboat',{title:'Shield Platform',subtitle:'Platform',points:'5',attackValue:3,attackMax:2,keywords:'',heading:'Passive',body:'Absorb hits within 3 DU.'});
  update('objective','Tech Incursor',{title:'Patrol Craft',points:'3',body:'Activates as a **Fast Light Ship**.\n\n**Move 4 DU** towards the closest vessel, then perform **Attack 3** once against each of the two closest separate targets.'});
  update('overdrive','Energy Surge',{heading:'COMMAND / COMBAT PHASE',body:'Immediately add 2 Energy to one Reactor, up to its maximum capacity.\n\nYou can play this after assigning Energy from the Reactor.'});
  doc.decks.character.cards.sort((a,b)=>a.content.title.localeCompare(b.content.title,'en',{sensitivity:'base'}));
  for (const kind of deckTypes){
    doc.decks[kind].cards.forEach((card,i)=>card.content.code=cardCode(kind,i+1));
  }
}

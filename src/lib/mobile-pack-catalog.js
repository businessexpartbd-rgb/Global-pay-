export const mobilePacks=[
 {gb:0,days:7,price:99},{gb:0,days:15,price:150},{gb:0,days:30,price:550},
 {gb:0,days:60,price:550*2*80/100},{gb:0,days:90,price:550*2*80/100*2*80/100},
 {gb:100,days:30,price:99},{gb:200,days:30,price:150},
 {gb:500,days:30,price:300},{gb:1000,days:30,price:500}
].map(pack=>({...pack,id:pack.gb?'gb-'+pack.gb:'unlimited-'+pack.days}));
export const rechargeNetworks=['gp','robi','airtel','banglalink','teletalk'];

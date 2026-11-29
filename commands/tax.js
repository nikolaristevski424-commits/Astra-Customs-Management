const {SlashCommandBuilder} = require('discord.js');
const config = require('../utils/config');
const {makeCard,COLORS} = require('../utils/visualSystem');
const {receiveForPay,payForReceive} = require('../utils/tax');

const robux=n=>'R$'+Number(n).toLocaleString('en-US');
function taxCard(cfg,amount){
    const price=payForReceive(amount);
    const received=receiveForPay(amount);
    const fee=amount-received;
    return makeCard(cfg,{
        title:'Robux Tax Calculator',
        subtitle:'PRICING TOOLS  /  ROBLOX MARKETPLACE',
        bannerKey:'order',
        intro:'Compare the price customers pay with what you receive after a typical **30% Roblox marketplace fee**.',
        details:[
            '**01  /  YOU WANT TO RECEIVE**\\n'+
            '**'+robux(amount)+'** after tax → charge **'+robux(price)+'** to receive at least that amount.',
            '**02  /  CUSTOMER PAYS**\\n'+
            'Customer pays **'+robux(amount)+'** → you receive **'+robux(received)+
            '** after an estimated **'+robux(fee)+'** marketplace fee.'
        ],
        note:'**For accurate quotes**  Always confirm the applicable Roblox fee, rounding and payment method before taking payment.\\n'+
             '**Need an order?** Use the order panel.  ·  **Terms:** https://astra-customs-terms.vercel.app/',
        accentColor:COLORS.primary
    });
}

module.exports={
    taxCard,
    data:new SlashCommandBuilder().setName('tax')
        .setDescription('Public Roblox marketplace tax estimate, with both pricing directions.')
        .addIntegerOption(o=>o.setName('amount').setDescription('Robux amount to estimate').setRequired(true).setMinValue(1).setMaxValue(1000000000)),
    async execute(interaction){
        const amount=interaction.options.getInteger('amount',true);
        return interaction.reply(taxCard(config.getConfig(interaction.guildId),amount));
    }
};

require('dotenv').config();
const { 
    Client, 
    GatewayIntentBits, 
    Events, 
    ActionRowBuilder, 
    ButtonBuilder, 
    ButtonStyle, 
    EmbedBuilder,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle
} = require('discord.js');

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMessages
    ]
});

const VERIFY_CHANNEL_ID = process.env.VERIFY_CHANNEL_ID;
const VERIFIED_ROLE_ID = process.env.VERIFIED_ROLE_ID;

const verificationCodes = new Map();

function generateVerificationCode() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
        code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
}

client.once(Events.ClientReady, async (c) => {
    console.log(`✅ Connecté en tant que ${c.user.tag}`);

    const channel = await client.channels.fetch(VERIFY_CHANNEL_ID);
    if (!channel) return;

    const embed = new EmbedBuilder()
        .setTitle('🔒 Vérification par Captcha')
        .setDescription(
            'Bienvenue dans #verification !\n\n' +
            '**Fais-toi vérifier en 3 étapes :**\n' +
            '1️⃣ Clique sur le bouton **"Vérifier"** ci-dessous\n' +
            '2️⃣ Un code apparaîtra dans une fenêtre\n' +
            '3️⃣ Recopie le code exactement pour être vérifié ✅\n\n' +
            '⚠️ **Attention :** Tu as 2 minutes pour valider ton code.'
        )
        .setColor(0x2B2D31)
        .setFooter({ text: 'FranceBrainrot • Vérification sécurisée' });

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('start_verification')
            .setLabel('✅ Vérifier')
            .setStyle(ButtonStyle.Success)
    );

    const messages = await channel.messages.fetch({ limit: 10 });
    const existing = messages.find(m => m.author.id === client.user.id && m.components.length > 0);
    if (!existing) {
        await channel.send({ embeds: [embed], components: [row] });
    }
});

client.on(Events.InteractionCreate, async (interaction) => {
    if (!interaction.isButton()) return;
    if (interaction.customId !== 'start_verification') return;

    const member = interaction.member;
    if (member.roles.cache.has(VERIFIED_ROLE_ID)) {
        return interaction.reply({ 
            content: '✅ Tu es **déjà vérifié** !', 
            ephemeral: true 
        });
    }

    const code = generateVerificationCode();
    verificationCodes.set(interaction.user.id, {
        code: code,
        timestamp: Date.now()
    });

    const modal = new ModalBuilder()
        .setCustomId('verification_modal')
        .setTitle('🔑 Vérification par code');

    const codeInput = new TextInputBuilder()
        .setCustomId('code_input')
        .setLabel(`Recopie ce code exactement : ${code}`)
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Exemple: AB3X9Z')
        .setMinLength(6)
        .setMaxLength(6)
        .setRequired(true);

    const row = new ActionRowBuilder().addComponents(codeInput);
    modal.addComponents(row);

    await interaction.showModal(modal);
});

client.on(Events.InteractionCreate, async (interaction) => {
    if (!interaction.isModalSubmit()) return;
    if (interaction.customId !== 'verification_modal') return;

    await interaction.deferReply({ ephemeral: true });

    const userId = interaction.user.id;
    const enteredCode = interaction.fields.getTextInputValue('code_input').toUpperCase();

    const storedData = verificationCodes.get(userId);

    if (!storedData) {
        return interaction.editReply({ 
            content: '❌ Aucune vérification en cours. Clique à nouveau sur **"Vérifier"** pour recommencer.'
        });
    }

    const timeElapsed = Date.now() - storedData.timestamp;
    if (timeElapsed > 2 * 60 * 1000) {
        verificationCodes.delete(userId);
        return interaction.editReply({ 
            content: '⏰ **Temps écoulé !** Le code a expiré. Clique à nouveau sur **"Vérifier"** pour recommencer.'
        });
    }

    if (enteredCode === storedData.code) {
        try {
            const role = await interaction.guild.roles.fetch(VERIFIED_ROLE_ID);
            await interaction.member.roles.add(role);
            verificationCodes.delete(userId);

            await interaction.editReply({ 
                content: '✅ **Félicitations !** Tu es maintenant vérifié(e) ! Bienvenue sur le serveur 🎉'
            });
        } catch (error) {
            console.error(error);
            await interaction.editReply({ 
                content: '❌ Une erreur est survenue. Contacte un administrateur.'
            });
        }
    } else {
        await interaction.editReply({ 
            content: `❌ **Code incorrect !** Tu as écrit : \`${enteredCode}\`\nLe code attendu était : \`${storedData.code}\`\n\nClique à nouveau sur **"Vérifier"** pour réessayer.`
        });
    }
});

client.login(process.env.BOT_TOKEN);
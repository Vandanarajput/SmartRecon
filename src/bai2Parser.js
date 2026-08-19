class BAI2Parser {
  static parse(fileBuffer) {
    const lines = fileBuffer.toString('utf-8').split(/\r?\n/);
    const parsedData = { header: {}, accounts: [] };
    let currentAccount = null;

    for (let i = 0; i < lines.length; i++) {
      let line = lines[i].trim();
      if (!line || line.startsWith('/')) continue;

      while (i + 1 < lines.length && lines[i + 1].trim().startsWith('88,')) {
        i++;
        line += lines[i].trim().substring(3);
      }

      const fields = line.split(',');
      const recordType = fields[0];

      switch (recordType) {
        case '01':
          parsedData.header = {
            senderId: fields[1],
            receiverId: fields[2],
            fileCreationDate: fields[3],
            fileCreationTime: fields[4]
          };
          break;

        case '03':
          if (currentAccount) parsedData.accounts.push(currentAccount);
          currentAccount = {
            accountNumber: fields[1],
            currency: fields[2] || 'USD',
            closingBalance: this.amountToNumber(fields[4]),
            transactions: []
          };
          break;

        case '16':
          if (currentAccount) {
            const typeCode = parseInt(fields[1], 10);
            currentAccount.transactions.push({
              typeCode: fields[1],
              amount: this.amountToNumber(fields[2]),
              isCredit: typeCode >= 100 && typeCode < 400,
              checkNumber: fields[4] && fields[4] !== '0' ? fields[4] : null,
              text: fields.slice(5).join(',').replace(/\/$/, '').trim()
            });
          }
          break;

        case '49':
          if (currentAccount) {
            parsedData.accounts.push(currentAccount);
            currentAccount = null;
          }
          break;
      }
    }

    if (currentAccount) parsedData.accounts.push(currentAccount);
    return parsedData;
  }

  static amountToNumber(amountStr) {
    if (!amountStr) return 0.0;
    const cleaned = String(amountStr).replace(/\/$/, '');
    const val = parseInt(cleaned, 10);
    return isNaN(val) ? 0.0 : val / 100;
  }
}

module.exports = BAI2Parser;

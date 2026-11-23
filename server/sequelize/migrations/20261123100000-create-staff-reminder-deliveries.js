"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("staff_reminder_deliveries", {
      id: { type: Sequelize.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
      resource_type: { type: Sequelize.ENUM("feedback", "fraud_report"), allowNull: false },
      resource_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false },
      recipient_id: {
        type: Sequelize.BIGINT.UNSIGNED,
        allowNull: false,
        references: { model: "users", key: "id" },
        onDelete: "CASCADE",
        onUpdate: "CASCADE",
      },
      last_attempt_at: { type: Sequelize.DATE, allowNull: true },
      last_sent_at: { type: Sequelize.DATE, allowNull: true },
      last_failure_at: { type: Sequelize.DATE, allowNull: true },
      failure_count: { type: Sequelize.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
    });

    await queryInterface.addIndex(
      "staff_reminder_deliveries",
      ["resource_type", "resource_id", "recipient_id"],
      { unique: true, name: "staff_reminder_deliveries_resource_recipient_unique" },
    );
    await queryInterface.addIndex("staff_reminder_deliveries", ["last_sent_at"], {
      name: "staff_reminder_deliveries_last_sent",
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable("staff_reminder_deliveries");
  },
};

"use strict";

module.exports = (sequelize, DataTypes) => {
  const StaffReminderDelivery = sequelize.define(
    "StaffReminderDelivery",
    {
      id: {
        type: DataTypes.BIGINT.UNSIGNED,
        autoIncrement: true,
        primaryKey: true,
      },
      resourceType: {
        type: DataTypes.ENUM("feedback", "fraud_report"),
        allowNull: false,
      },
      // Polymorphic reference to feedback.id or fraud_reports.id.
      resourceId: {
        type: DataTypes.BIGINT.UNSIGNED,
        allowNull: false,
      },
      recipientId: {
        type: DataTypes.BIGINT.UNSIGNED,
        allowNull: false,
        references: { model: "users", key: "id" },
        onDelete: "CASCADE",
        onUpdate: "CASCADE",
      },
      lastAttemptAt: DataTypes.DATE,
      lastSentAt: DataTypes.DATE,
      lastFailureAt: DataTypes.DATE,
      failureCount: {
        type: DataTypes.INTEGER.UNSIGNED,
        allowNull: false,
        defaultValue: 0,
      },
    },
    {
      tableName: "staff_reminder_deliveries",
      indexes: [
        {
          unique: true,
          fields: ["resource_type", "resource_id", "recipient_id"],
          name: "staff_reminder_deliveries_resource_recipient_unique",
        },
        { fields: ["last_sent_at"], name: "staff_reminder_deliveries_last_sent" },
      ],
    },
  );

  StaffReminderDelivery.associate = (models) => {
    StaffReminderDelivery.belongsTo(models.User, { foreignKey: "recipientId", as: "recipient" });
  };

  return StaffReminderDelivery;
};

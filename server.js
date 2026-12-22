// server.ts
import "dotenv/config";
import crypto from "crypto";
import express from "express";
import fs from "fs";
import http from "http";
import path from "path";
import Database from "better-sqlite3";
import * as webpush from "web-push";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

// src/utils/i18nAndCurrency.ts
var RAW_195_COUNTRIES = [
  ["ae", "\u{1F1E6}\u{1F1EA}", "UAE", "AED", 1, "+971", "50 123 4567"],
  ["pk", "\u{1F1F5}\u{1F1F0}", "Pakistan", "PKR", 75.5, "+92", "300 1234567"],
  ["in", "\u{1F1EE}\u{1F1F3}", "India", "INR", 22.85, "+91", "98123 45678"],
  ["sa", "\u{1F1F8}\u{1F1E6}", "Saudi Arabia", "SAR", 1.02, "+966", "50 123 4567"],
  ["qa", "\u{1F1F6}\u{1F1E6}", "Qatar", "QAR", 0.99, "+974", "5512 3456"],
  ["kw", "\u{1F1F0}\u{1F1FC}", "Kuwait", "KWD", 0.084, "+965", "5012 3456"],
  ["om", "\u{1F1F4}\u{1F1F2}", "Oman", "OMR", 0.105, "+968", "9212 3456"],
  ["bh", "\u{1F1E7}\u{1F1ED}", "Bahrain", "BHD", 0.103, "+973", "3612 3456"],
  ["bd", "\u{1F1E7}\u{1F1E9}", "Bangladesh", "BDT", 32.5, "+880", "1712 345678"],
  ["ph", "\u{1F1F5}\u{1F1ED}", "Philippines", "PHP", 15.8, "+63", "917 123 4567"],
  ["gb", "\u{1F1EC}\u{1F1E7}", "United Kingdom", "GBP", 0.215, "+44", "7700 900123"],
  ["us", "\u{1F1FA}\u{1F1F8}", "United States", "USD", 0.272, "+1", "415 555 0199"],
  ["eg", "\u{1F1EA}\u{1F1EC}", "Egypt", "EGP", 13.4, "+20", "100 123 4567"],
  ["np", "\u{1F1F3}\u{1F1F5}", "Nepal", "NPR", 36.5, "+977", "984 1234567"],
  ["lk", "\u{1F1F1}\u{1F1F0}", "Sri Lanka", "LKR", 81.2, "+94", "71 234 5678"],
  ["af", "\u{1F1E6}\u{1F1EB}", "Afghanistan", "AFN", 19.2, "+93", "70 123 4567"],
  ["al", "\u{1F1E6}\u{1F1F1}", "Albania", "ALL", 24.8, "+355", "69 123 4567"],
  ["dz", "\u{1F1E9}\u{1F1FF}", "Algeria", "DZD", 36.4, "+213", "551 23 45 67"],
  ["ad", "\u{1F1E6}\u{1F1E9}", "Andorra", "EUR", 0.251, "+376", "312 345"],
  ["ao", "\u{1F1E6}\u{1F1F4}", "Angola", "AOA", 248, "+244", "923 123 456"],
  ["ag", "\u{1F1E6}\u{1F1EC}", "Antigua & Barbuda", "XCD", 0.735, "+1-268", "464 1234"],
  ["ar", "\u{1F1E6}\u{1F1F7}", "Argentina", "ARS", 268, "+54", "11 2345 6789"],
  ["am", "\u{1F1E6}\u{1F1F2}", "Armenia", "AMD", 105.5, "+374", "77 123456"],
  ["au", "\u{1F1E6}\u{1F1FA}", "Australia", "AUD", 0.415, "+61", "412 345 678"],
  ["at", "\u{1F1E6}\u{1F1F9}", "Austria", "EUR", 0.251, "+43", "664 1234567"],
  ["az", "\u{1F1E6}\u{1F1FF}", "Azerbaijan", "AZN", 0.463, "+994", "50 123 45 67"],
  ["bs", "\u{1F1E7}\u{1F1F8}", "Bahamas", "BSD", 0.272, "+1-242", "359 1234"],
  ["bb", "\u{1F1E7}\u{1F1E7}", "Barbados", "BBD", 0.545, "+1-246", "231 1234"],
  ["by", "\u{1F1E7}\u{1F1FE}", "Belarus", "BYN", 0.89, "+375", "29 123 4567"],
  ["be", "\u{1F1E7}\u{1F1EA}", "Belgium", "EUR", 0.251, "+32", "470 12 34 56"],
  ["bz", "\u{1F1E7}\u{1F1FF}", "Belize", "BZD", 0.545, "+501", "610 1234"],
  ["bj", "\u{1F1E7}\u{1F1EF}", "Benin", "XOF", 164.8, "+229", "97 12 34 56"],
  ["bt", "\u{1F1E7}\u{1F1F9}", "Bhutan", "BTN", 22.85, "+975", "17 12 34 56"],
  ["bo", "\u{1F1E7}\u{1F1F4}", "Bolivia", "BOB", 1.88, "+591", "712 34567"],
  ["ba", "\u{1F1E7}\u{1F1E6}", "Bosnia & Herzegovina", "BAM", 0.491, "+387", "61 123 456"],
  ["bw", "\u{1F1E7}\u{1F1FC}", "Botswana", "BWP", 3.68, "+267", "71 123 456"],
  ["br", "\u{1F1E7}\u{1F1F7}", "Brazil", "BRL", 1.56, "+55", "11 91234 5678"],
  ["bn", "\u{1F1E7}\u{1F1F3}", "Brunei", "BND", 0.365, "+673", "712 3456"],
  ["bg", "\u{1F1E7}\u{1F1EC}", "Bulgaria", "BGN", 0.491, "+359", "88 123 4567"],
  ["bf", "\u{1F1E7}\u{1F1EB}", "Burkina Faso", "XOF", 164.8, "+226", "70 12 34 56"],
  ["bi", "\u{1F1E7}\u{1F1EE}", "Burundi", "BIF", 792, "+257", "79 123 456"],
  ["cv", "\u{1F1E8}\u{1F1FB}", "Cabo Verde", "CVE", 27.7, "+238", "991 12 34"],
  ["kh", "\u{1F1F0}\u{1F1ED}", "Cambodia", "KHR", 1108, "+855", "12 123 456"],
  ["cm", "\u{1F1E8}\u{1F1F2}", "Cameroon", "XAF", 164.8, "+237", "671 23 45 67"],
  ["ca", "\u{1F1E8}\u{1F1E6}", "Canada", "CAD", 0.378, "+1", "416 555 0199"],
  ["cf", "\u{1F1E8}\u{1F1EB}", "Central African Republic", "XAF", 164.8, "+236", "70 12 34 56"],
  ["td", "\u{1F1F9}\u{1F1E9}", "Chad", "XAF", 164.8, "+235", "66 12 34 56"],
  ["cl", "\u{1F1E8}\u{1F1F1}", "Chile", "CLP", 262, "+56", "9 1234 5678"],
  ["cn", "\u{1F1E8}\u{1F1F3}", "China", "CNY", 1.96, "+86", "138 0013 8000"],
  ["co", "\u{1F1E8}\u{1F1F4}", "Colombia", "COP", 1185, "+57", "310 1234567"],
  ["km", "\u{1F1F0}\u{1F1F2}", "Comoros", "KMF", 123.6, "+269", "321 12 34"],
  ["cg", "\u{1F1E8}\u{1F1EC}", "Congo", "XAF", 164.8, "+242", "06 123 4567"],
  ["cd", "\u{1F1E8}\u{1F1E9}", "DR Congo", "CDF", 775, "+243", "81 123 4567"],
  ["cr", "\u{1F1E8}\u{1F1F7}", "Costa Rica", "CRC", 139.5, "+506", "8312 3456"],
  ["ci", "\u{1F1E8}\u{1F1EE}", "Ivory Coast", "XOF", 164.8, "+225", "07 12 34 56 78"],
  ["hr", "\u{1F1ED}\u{1F1F7}", "Croatia", "EUR", 0.251, "+385", "91 123 4567"],
  ["cu", "\u{1F1E8}\u{1F1FA}", "Cuba", "CUP", 6.53, "+53", "5 1234567"],
  ["cy", "\u{1F1E8}\u{1F1FE}", "Cyprus", "EUR", 0.251, "+357", "96 123456"],
  ["cz", "\u{1F1E8}\u{1F1FF}", "Czechia", "CZK", 6.38, "+420", "601 123 456"],
  ["dk", "\u{1F1E9}\u{1F1F0}", "Denmark", "DKK", 1.87, "+45", "20 12 34 56"],
  ["dj", "\u{1F1E9}\u{1F1EF}", "Djibouti", "DJF", 48.4, "+253", "77 12 34 56"],
  ["dm", "\u{1F1E9}\u{1F1F2}", "Dominica", "XCD", 0.735, "+1-767", "225 1234"],
  ["do", "\u{1F1E9}\u{1F1F4}", "Dominican Republic", "DOP", 16.4, "+1-809", "234 5678"],
  ["ec", "\u{1F1EA}\u{1F1E8}", "Ecuador", "USD", 0.272, "+593", "99 123 4567"],
  ["sv", "\u{1F1F8}\u{1F1FB}", "El Salvador", "USD", 0.272, "+503", "7012 3456"],
  ["gq", "\u{1F1EC}\u{1F1F6}", "Equatorial Guinea", "XAF", 164.8, "+240", "222 123 456"],
  ["er", "\u{1F1EA}\u{1F1F7}", "Eritrea", "ERN", 4.08, "+291", "7 123 456"],
  ["ee", "\u{1F1EA}\u{1F1EA}", "Estonia", "EUR", 0.251, "+372", "512 3456"],
  ["sz", "\u{1F1F8}\u{1F1FF}", "Eswatini", "SZL", 4.88, "+268", "7612 3456"],
  ["et", "\u{1F1EA}\u{1F1F9}", "Ethiopia", "ETB", 33.4, "+251", "91 123 4567"],
  ["fj", "\u{1F1EB}\u{1F1EF}", "Fiji", "FJD", 0.615, "+679", "701 2345"],
  ["fi", "\u{1F1EB}\u{1F1EE}", "Finland", "EUR", 0.251, "+358", "40 123 4567"],
  ["fr", "\u{1F1EB}\u{1F1F7}", "France", "EUR", 0.251, "+33", "6 12 34 56 78"],
  ["ga", "\u{1F1EC}\u{1F1E6}", "Gabon", "XAF", 164.8, "+241", "06 12 34 56"],
  ["gm", "\u{1F1EC}\u{1F1F2}", "Gambia", "GMD", 19.3, "+220", "301 2345"],
  ["ge", "\u{1F1EC}\u{1F1EA}", "Georgia", "GEL", 0.745, "+995", "555 12 34 56"],
  ["de", "\u{1F1E9}\u{1F1EA}", "Germany", "EUR", 0.251, "+49", "1512 3456789"],
  ["gh", "\u{1F1EC}\u{1F1ED}", "Ghana", "GHS", 4.25, "+233", "24 123 4567"],
  ["gr", "\u{1F1EC}\u{1F1F7}", "Greece", "EUR", 0.251, "+30", "691 234 5678"],
  ["gd", "\u{1F1EC}\u{1F1E9}", "Grenada", "XCD", 0.735, "+1-473", "403 1234"],
  ["gt", "\u{1F1EC}\u{1F1F9}", "Guatemala", "GTQ", 2.1, "+502", "5123 4567"],
  ["gn", "\u{1F1EC}\u{1F1F3}", "Guinea", "GNF", 2345, "+224", "621 12 34 56"],
  ["gw", "\u{1F1EC}\u{1F1FC}", "Guinea-Bissau", "XOF", 164.8, "+245", "955 123 456"],
  ["gy", "\u{1F1EC}\u{1F1FE}", "Guyana", "GYD", 56.9, "+592", "609 1234"],
  ["ht", "\u{1F1ED}\u{1F1F9}", "Haiti", "HTG", 35.8, "+509", "34 12 3456"],
  ["hn", "\u{1F1ED}\u{1F1F3}", "Honduras", "HNL", 6.85, "+504", "9123 4567"],
  ["hu", "\u{1F1ED}\u{1F1FA}", "Hungary", "HUF", 103.5, "+36", "20 123 4567"],
  ["is", "\u{1F1EE}\u{1F1F8}", "Iceland", "ISK", 37.6, "+354", "610 1234"],
  ["id", "\u{1F1EE}\u{1F1E9}", "Indonesia", "IDR", 4280, "+62", "812 3456 7890"],
  ["ir", "\u{1F1EE}\u{1F1F7}", "Iran", "IRR", 11450, "+98", "912 345 6789"],
  ["iq", "\u{1F1EE}\u{1F1F6}", "Iraq", "IQD", 356.5, "+964", "770 123 4567"],
  ["ie", "\u{1F1EE}\u{1F1EA}", "Ireland", "EUR", 0.251, "+353", "85 123 4567"],
  ["il", "\u{1F1EE}\u{1F1F1}", "Israel", "ILS", 1.01, "+972", "50 123 4567"],
  ["it", "\u{1F1EE}\u{1F1F9}", "Italy", "EUR", 0.251, "+39", "312 345 6789"],
  ["jm", "\u{1F1EF}\u{1F1F2}", "Jamaica", "JMD", 42.9, "+1-876", "310 1234"],
  ["jp", "\u{1F1EF}\u{1F1F5}", "Japan", "JPY", 41.8, "+81", "90 1234 5678"],
  ["jo", "\u{1F1EF}\u{1F1F4}", "Jordan", "JOD", 0.193, "+962", "79 123 4567"],
  ["kz", "\u{1F1F0}\u{1F1FF}", "Kazakhstan", "KZT", 134.5, "+7", "701 123 4567"],
  ["ke", "\u{1F1F0}\u{1F1EA}", "Kenya", "KES", 35.1, "+254", "712 345678"],
  ["ki", "\u{1F1F0}\u{1F1EE}", "Kiribati", "AUD", 0.415, "+686", "720 12345"],
  ["kp", "\u{1F1F0}\u{1F1F5}", "North Korea", "KPW", 245, "+850", "191 123 4567"],
  ["kr", "\u{1F1F0}\u{1F1F7}", "South Korea", "KRW", 378, "+82", "10 1234 5678"],
  ["kg", "\u{1F1F0}\u{1F1EC}", "Kyrgyzstan", "KGS", 23.6, "+996", "550 123 456"],
  ["la", "\u{1F1F1}\u{1F1E6}", "Laos", "LAK", 5960, "+856", "20 12 345 678"],
  ["lv", "\u{1F1F1}\u{1F1FB}", "Latvia", "EUR", 0.251, "+371", "21 234 567"],
  ["lb", "\u{1F1F1}\u{1F1E7}", "Lebanon", "LBP", 24350, "+961", "71 123 456"],
  ["ls", "\u{1F1F1}\u{1F1F8}", "Lesotho", "LSL", 4.88, "+266", "5012 3456"],
  ["lr", "\u{1F1F1}\u{1F1F7}", "Liberia", "LRD", 52.4, "+231", "77 012 3456"],
  ["ly", "\u{1F1F1}\u{1F1FE}", "Libya", "LYD", 1.32, "+218", "91 123 4567"],
  ["li", "\u{1F1F1}\u{1F1EE}", "Liechtenstein", "CHF", 0.239, "+423", "660 1234"],
  ["lt", "\u{1F1F1}\u{1F1F9}", "Lithuania", "EUR", 0.251, "+370", "612 34567"],
  ["lu", "\u{1F1F1}\u{1F1FA}", "Luxembourg", "EUR", 0.251, "+352", "621 123 456"],
  ["mg", "\u{1F1F2}\u{1F1EC}", "Madagascar", "MGA", 1245, "+261", "32 12 345 67"],
  ["mw", "\u{1F1F2}\u{1F1FC}", "Malawi", "MWK", 472, "+265", "991 23 45 67"],
  ["my", "\u{1F1F2}\u{1F1FE}", "Malaysia", "MYR", 1.21, "+60", "12 345 6789"],
  ["mv", "\u{1F1F2}\u{1F1FB}", "Maldives", "MVR", 4.19, "+960", "771 2345"],
  ["ml", "\u{1F1F2}\u{1F1F1}", "Mali", "XOF", 164.8, "+223", "65 12 34 56"],
  ["mt", "\u{1F1F2}\u{1F1F9}", "Malta", "EUR", 0.251, "+356", "7912 3456"],
  ["mh", "\u{1F1F2}\u{1F1ED}", "Marshall Islands", "USD", 0.272, "+692", "235 1234"],
  ["mr", "\u{1F1F2}\u{1F1F7}", "Mauritania", "MRU", 10.8, "+222", "22 12 34 56"],
  ["mu", "\u{1F1F2}\u{1F1FA}", "Mauritius", "MUR", 12.6, "+230", "5251 2345"],
  ["mx", "\u{1F1F2}\u{1F1FD}", "Mexico", "MXN", 5.48, "+52", "55 1234 5678"],
  ["fm", "\u{1F1EB}\u{1F1F2}", "Micronesia", "USD", 0.272, "+691", "350 1234"],
  ["md", "\u{1F1F2}\u{1F1E9}", "Moldova", "MDL", 4.88, "+373", "621 12 345"],
  ["mc", "\u{1F1F2}\u{1F1E8}", "Monaco", "EUR", 0.251, "+377", "6 12 34 56 78"],
  ["mn", "\u{1F1F2}\u{1F1F3}", "Mongolia", "MNT", 925, "+976", "8812 3456"],
  ["me", "\u{1F1F2}\u{1F1EA}", "Montenegro", "EUR", 0.251, "+382", "67 123 456"],
  ["ma", "\u{1F1F2}\u{1F1E6}", "Morocco", "MAD", 2.71, "+212", "612 345678"],
  ["mz", "\u{1F1F2}\u{1F1FF}", "Mozambique", "MZN", 17.4, "+258", "82 123 4567"],
  ["mm", "\u{1F1F2}\u{1F1F2}", "Myanmar", "MMK", 572, "+95", "9 123 456 789"],
  ["na", "\u{1F1F3}\u{1F1E6}", "Namibia", "NAD", 4.88, "+264", "81 123 4567"],
  ["nr", "\u{1F1F3}\u{1F1F7}", "Nauru", "AUD", 0.415, "+674", "557 1234"],
  ["nl", "\u{1F1F3}\u{1F1F1}", "Netherlands", "EUR", 0.251, "+31", "6 12345678"],
  ["nz", "\u{1F1F3}\u{1F1FF}", "New Zealand", "NZD", 0.456, "+64", "21 123 4567"],
  ["ni", "\u{1F1F3}\u{1F1EE}", "Nicaragua", "NIO", 10, "+505", "8123 4567"],
  ["ne", "\u{1F1F3}\u{1F1EA}", "Niger", "XOF", 164.8, "+227", "90 12 34 56"],
  ["ng", "\u{1F1F3}\u{1F1EC}", "Nigeria", "NGN", 445, "+234", "803 123 4567"],
  ["mk", "\u{1F1F2}\u{1F1F0}", "North Macedonia", "MKD", 15.45, "+389", "70 123 456"],
  ["no", "\u{1F1F3}\u{1F1F4}", "Norway", "NOK", 2.98, "+47", "412 34 567"],
  ["pw", "\u{1F1F5}\u{1F1FC}", "Palau", "USD", 0.272, "+680", "620 1234"],
  ["ps", "\u{1F1F5}\u{1F1F8}", "Palestine", "ILS", 1.01, "+970", "59 123 4567"],
  ["pa", "\u{1F1F5}\u{1F1E6}", "Panama", "PAB", 0.272, "+507", "6123 4567"],
  ["pg", "\u{1F1F5}\u{1F1EC}", "Papua New Guinea", "PGK", 1.08, "+675", "7012 3456"],
  ["py", "\u{1F1F5}\u{1F1FE}", "Paraguay", "PYG", 2110, "+595", "961 123456"],
  ["pe", "\u{1F1F5}\u{1F1EA}", "Peru", "PEN", 1.02, "+51", "912 345 678"],
  ["pl", "\u{1F1F5}\u{1F1F1}", "Poland", "PLN", 1.09, "+48", "501 234 567"],
  ["pt", "\u{1F1F5}\u{1F1F9}", "Portugal", "EUR", 0.251, "+351", "912 345 678"],
  ["ro", "\u{1F1F7}\u{1F1F4}", "Romania", "RON", 1.25, "+40", "712 345 678"],
  ["ru", "\u{1F1F7}\u{1F1FA}", "Russia", "RUB", 26.8, "+7", "912 345 6789"],
  ["rw", "\u{1F1F7}\u{1F1FC}", "Rwanda", "RWF", 371, "+250", "788 123 456"],
  ["kn", "\u{1F1F0}\u{1F1F3}", "Saint Kitts & Nevis", "XCD", 0.735, "+1-869", "765 1234"],
  ["lc", "\u{1F1F1}\u{1F1E8}", "Saint Lucia", "XCD", 0.735, "+1-758", "284 1234"],
  ["vc", "\u{1F1FB}\u{1F1E8}", "Saint Vincent & Grenadines", "XCD", 0.735, "+1-784", "430 1234"],
  ["ws", "\u{1F1FC}\u{1F1F8}", "Samoa", "WST", 0.745, "+685", "721 2345"],
  ["sm", "\u{1F1F8}\u{1F1F2}", "San Marino", "EUR", 0.251, "+378", "66 123456"],
  ["st", "\u{1F1F8}\u{1F1F9}", "Sao Tome & Principe", "STN", 6.15, "+239", "981 2345"],
  ["sn", "\u{1F1F8}\u{1F1F3}", "Senegal", "XOF", 164.8, "+221", "77 123 45 67"],
  ["rs", "\u{1F1F7}\u{1F1F8}", "Serbia", "RSD", 29.4, "+381", "60 1234567"],
  ["sc", "\u{1F1F8}\u{1F1E8}", "Seychelles", "SCR", 3.74, "+248", "2 512 345"],
  ["sl", "\u{1F1F8}\u{1F1F1}", "Sierra Leone", "SLE", 6.15, "+232", "25 123456"],
  ["sg", "\u{1F1F8}\u{1F1EC}", "Singapore", "SGD", 0.365, "+65", "9123 4567"],
  ["sk", "\u{1F1F8}\u{1F1F0}", "Slovakia", "EUR", 0.251, "+421", "905 123 456"],
  ["si", "\u{1F1F8}\u{1F1EE}", "Slovenia", "EUR", 0.251, "+386", "31 234 567"],
  ["sb", "\u{1F1F8}\u{1F1E7}", "Solomon Islands", "SBD", 2.29, "+677", "741 2345"],
  ["so", "\u{1F1F8}\u{1F1F4}", "Somalia", "SOS", 155, "+252", "61 1234567"],
  ["za", "\u{1F1FF}\u{1F1E6}", "South Africa", "ZAR", 4.88, "+27", "82 123 4567"],
  ["ss", "\u{1F1F8}\u{1F1F8}", "South Sudan", "SSP", 355, "+211", "921 123 456"],
  ["es", "\u{1F1EA}\u{1F1F8}", "Spain", "EUR", 0.251, "+34", "612 34 56 78"],
  ["sd", "\u{1F1F8}\u{1F1E9}", "Sudan", "SDG", 163.5, "+249", "91 123 4567"],
  ["sr", "\u{1F1F8}\u{1F1F7}", "Suriname", "SRD", 9.65, "+597", "741 2345"],
  ["se", "\u{1F1F8}\u{1F1EA}", "Sweden", "SEK", 2.91, "+46", "70 123 45 67"],
  ["ch", "\u{1F1E8}\u{1F1ED}", "Switzerland", "CHF", 0.239, "+41", "78 123 45 67"],
  ["sy", "\u{1F1F8}\u{1F1FE}", "Syria", "SYP", 3540, "+963", "933 123 456"],
  ["tw", "\u{1F1F9}\u{1F1FC}", "Taiwan", "TWD", 8.75, "+886", "912 345 678"],
  ["tj", "\u{1F1F9}\u{1F1EF}", "Tajikistan", "TJS", 2.91, "+992", "917 12 3456"],
  ["tz", "\u{1F1F9}\u{1F1FF}", "Tanzania", "TZS", 728, "+255", "712 345 678"],
  ["th", "\u{1F1F9}\u{1F1ED}", "Thailand", "THB", 9.35, "+66", "81 234 5678"],
  ["tl", "\u{1F1F9}\u{1F1F1}", "Timor-Leste", "USD", 0.272, "+670", "7721 2345"],
  ["tg", "\u{1F1F9}\u{1F1EC}", "Togo", "XOF", 164.8, "+228", "90 12 34 56"],
  ["to", "\u{1F1F9}\u{1F1F4}", "Tonga", "TOP", 0.642, "+676", "771 2345"],
  ["tt", "\u{1F1F9}\u{1F1F9}", "Trinidad & Tobago", "TTD", 1.85, "+1-868", "291 1234"],
  ["tn", "\u{1F1F9}\u{1F1F3}", "Tunisia", "TND", 0.848, "+216", "20 123 456"],
  ["tr", "\u{1F1F9}\u{1F1F7}", "Turkey", "TRY", 9.35, "+90", "532 123 45 67"],
  ["tm", "\u{1F1F9}\u{1F1F2}", "Turkmenistan", "TMT", 0.953, "+993", "66 123456"],
  ["tv", "\u{1F1F9}\u{1F1FB}", "Tuvalu", "AUD", 0.415, "+688", "901 234"],
  ["ug", "\u{1F1FA}\u{1F1EC}", "Uganda", "UGX", 998, "+256", "712 345678"],
  ["ua", "\u{1F1FA}\u{1F1E6}", "Ukraine", "UAH", 11.25, "+380", "50 123 4567"],
  ["uy", "\u{1F1FA}\u{1F1FE}", "Uruguay", "UYU", 11.4, "+598", "94 123 456"],
  ["uz", "\u{1F1FA}\u{1F1FF}", "Uzbekistan", "UZS", 3480, "+998", "90 123 45 67"],
  ["vu", "\u{1F1FB}\u{1F1FA}", "Vanuatu", "VUV", 32.5, "+678", "591 2345"],
  ["va", "\u{1F1FB}\u{1F1E6}", "Vatican City", "EUR", 0.251, "+379", "06 698 1234"],
  ["ve", "\u{1F1FB}\u{1F1EA}", "Venezuela", "VES", 12.1, "+58", "412 1234567"],
  ["vn", "\u{1F1FB}\u{1F1F3}", "Vietnam", "VND", 6890, "+84", "91 234 56 78"],
  ["ye", "\u{1F1FE}\u{1F1EA}", "Yemen", "YER", 68.1, "+967", "712 345 678"],
  ["zm", "\u{1F1FF}\u{1F1F2}", "Zambia", "ZMW", 7.35, "+260", "95 5123456"],
  ["zw", "\u{1F1FF}\u{1F1FC}", "Zimbabwe", "ZWL", 87.5, "+263", "71 234 5678"]
];
var CURRENCY_SYMBOL_MAP = {
  AED: "\u062F.\u0625",
  AFN: "\u060B",
  ALL: "L",
  AMD: "\u058F",
  AOA: "Kz",
  ARS: "$",
  AUD: "A$",
  AZN: "\u20BC",
  BAM: "KM",
  BBD: "Bds$",
  BDT: "\u09F3",
  BGN: "\u043B\u0432",
  BHD: ".\u062F.\u0628",
  BIF: "FBu",
  BND: "B$",
  BOB: "Bs.",
  BRL: "R$",
  BSD: "B$",
  BTN: "Nu.",
  BWP: "P",
  BYN: "Br",
  BZD: "BZ$",
  CAD: "C$",
  CDF: "FC",
  CHF: "CHF",
  CLP: "CLP$",
  CNY: "\xA5",
  COP: "COL$",
  CRC: "\u20A1",
  CUP: "\u20B1",
  CVE: "$",
  CZK: "K\u010D",
  DJF: "Fdj",
  DKK: "kr",
  DOP: "RD$",
  DZD: "\u062F.\u062C",
  EGP: "E\xA3",
  ERN: "Nfk",
  ETB: "Br",
  EUR: "\u20AC",
  FJD: "FJ$",
  GBP: "\xA3",
  GEL: "\u20BE",
  GHS: "\u20B5",
  GMD: "D",
  GNF: "FG",
  GTQ: "Q",
  GYD: "G$",
  HNL: "L",
  HTG: "G",
  HUF: "Ft",
  IDR: "Rp",
  ILS: "\u20AA",
  INR: "\u20B9",
  IQD: "\u0639.\u062F",
  IRR: "\uFDFC",
  ISK: "kr",
  JMD: "J$",
  JOD: "\u062F.\u0627",
  JPY: "\xA5",
  KES: "KSh",
  KGS: "\u0441",
  KHR: "\u17DB",
  KMF: "CF",
  KPW: "\u20A9",
  KRW: "\u20A9",
  KWD: "\u062F.\u0643",
  KZT: "\u20B8",
  LAK: "\u20AD",
  LBP: "\u0644.\u0644",
  LKR: "Rs",
  LRD: "L$",
  LSL: "L",
  LYD: "\u0644.\u062F",
  MAD: "\u062F.\u0645.",
  MDL: "L",
  MGA: "Ar",
  MKD: "\u0434\u0435\u043D",
  MMK: "K",
  MNT: "\u20AE",
  MRU: "UM",
  MUR: "\u20A8",
  MVR: "Rf",
  MWK: "MK",
  MXN: "MX$",
  MYR: "RM",
  MZN: "MT",
  NAD: "N$",
  NGN: "\u20A6",
  NIO: "C$",
  NOK: "kr",
  NPR: "\u0930\u0942",
  NZD: "NZ$",
  OMR: "\u0631.\u0639.",
  PAB: "B/.",
  PEN: "S/",
  PGK: "K",
  PHP: "\u20B1",
  PKR: "\u20A8",
  PLN: "z\u0142",
  PYG: "\u20B2",
  QAR: "\u0631.\u0642",
  RON: "lei",
  RSD: "\u0434\u0438\u043D.",
  RUB: "\u20BD",
  RWF: "RF",
  SAR: "\uFDFC",
  SBD: "SI$",
  SCR: "\u20A8",
  SDG: "\u062C.\u0633.",
  SEK: "kr",
  SGD: "S$",
  SLE: "Le",
  SOS: "Sh",
  SRD: "SR$",
  SSP: "\xA3",
  STN: "Db",
  SYP: "\xA3S",
  SZL: "E",
  THB: "\u0E3F",
  TJS: "SM",
  TMT: "T",
  TND: "\u062F.\u062A",
  TOP: "T$",
  TRY: "\u20BA",
  TTD: "TT$",
  TWD: "NT$",
  TZS: "TSh",
  UAH: "\u20B4",
  UGX: "USh",
  USD: "$",
  UYU: "$U",
  UZS: "so\u02BBm",
  VES: "Bs.S",
  VND: "\u20AB",
  VUV: "VT",
  WST: "WS$",
  XAF: "FCFA",
  XCD: "EC$",
  XOF: "CFA",
  YER: "\uFDFC",
  ZAR: "R",
  ZMW: "ZK",
  ZWL: "Z$"
};
function getCurrencySymbol(code) {
  return CURRENCY_SYMBOL_MAP[code] || code;
}
var ALL_COUNTRIES = RAW_195_COUNTRIES.map(
  ([countryCode, flag, name, code, rateFromAed, dialCode, phonePlaceholder]) => ({
    countryCode,
    flag,
    name,
    code,
    symbol: getCurrencySymbol(code),
    rateFromAed,
    dialCode,
    phonePlaceholder,
    label: `${name} (${code})`
  })
);
var CURRENCY_MAP = Object.fromEntries(
  ALL_COUNTRIES.map((c) => [c.countryCode, c])
);
function getCountryByCode(countryCode) {
  return CURRENCY_MAP[countryCode] || CURRENCY_MAP.ae;
}
var VEHICLE_ORDER = [
  "bike",
  "car",
  "pickup1ton",
  "pickup3ton",
  "recovery",
  "pickup15ton"
];
var VEHICLE_SPECS = {
  bike: {
    id: "bike",
    name: "Motorcycle / Bike",
    shortName: "Bike",
    baseFareAed: 10,
    perKmAed: 0.8,
    eta: "5 Min",
    capacity: "Up to 25 kg \u2022 Documents & Parcels",
    desc: "Fast parcel & document delivery",
    defaultPhoto: "/assets/aistudio/Bike_eca3edff.jpg"
  },
  car: {
    id: "car",
    name: "Car / Sedan",
    shortName: "Car",
    baseFareAed: 18,
    perKmAed: 1.2,
    eta: "8 Min",
    capacity: "Up to 150 kg \u2022 Boxes & Luggage",
    desc: "Light cargo, luggage & medium boxes",
    defaultPhoto: "/assets/aistudio/Car_fb9ee617.jpg"
  },
  pickup1ton: {
    id: "pickup1ton",
    name: "Pickup 1 Ton",
    shortName: "Pickup 1 Ton",
    baseFareAed: 30,
    perKmAed: 1.8,
    eta: "10 Min",
    capacity: "1,000 kg \u2022 Sofa, Fridge, Appliances",
    desc: "Sofa, Fridge, Washing Machine",
    defaultPhoto: "/assets/aistudio/Pickup-1_Ton_515fa8d2.jpg"
  },
  pickup3ton: {
    id: "pickup3ton",
    name: "Pickup 3 Ton",
    shortName: "Pickup 3 Ton",
    baseFareAed: 50,
    perKmAed: 2.5,
    eta: "15 Min",
    capacity: "3,000 kg \u2022 Heavy & Bulk Cargo",
    desc: "Heavy cargo, shop goods, shifting",
    defaultPhoto: "/assets/aistudio/Pickup_3Ton_2a4a78fb.jpg"
  },
  recovery: {
    id: "recovery",
    name: "Recovery Vehicle",
    shortName: "Recovery",
    baseFareAed: 75,
    perKmAed: 3,
    eta: "15 Min",
    capacity: "Flatbed Tow \u2022 Cars, SUVs & Machinery",
    desc: "24/7 Flatbed Recovery & Roadside Tow",
    defaultPhoto: "/assets/aistudio/d2fe4ffc-3066-4a23-9239-15c60d77c748_e9ebe8d2.jpeg"
  },
  pickup15ton: {
    id: "pickup15ton",
    name: "Pickup 1.5 Ton",
    shortName: "Pickup 1.5 Ton",
    baseFareAed: 40,
    perKmAed: 2,
    eta: "12 Min",
    capacity: "1,500 kg \u2022 Medium Cargo & Shifting",
    desc: "Tata Intra 1.5 Ton Pickup \u2022 Boxes & Goods",
    defaultPhoto: "/assets/aistudio/6919e00e-55b9-4101-a341-baae22f2d1ea_25f4b6fe.jpeg"
  }
};
function getResolvedVehicleSpec(vehicleId, vehiclePricing) {
  const baseSpec = VEHICLE_SPECS[vehicleId] || VEHICLE_SPECS.pickup1ton;
  const override = vehiclePricing?.[vehicleId];
  const customShort = override?.shortName?.trim();
  const customName = override?.name?.trim();
  const customEta = override?.eta?.trim();
  const customPhoto = override?.photo?.trim();
  const isLegacyBroken = !customPhoto || customPhoto.includes("lh3.googleusercontent.com/aida/") || customPhoto.includes("/assets/aistudio/file_00000000") || customPhoto.includes("/src/assets/images/smartdrive_") || customPhoto.includes("smartdrive_bike_courier_") || customPhoto.includes("smartdrive_city_sedan_") || customPhoto.includes("smartdrive_3ton_truck_") || customPhoto.includes("IMG-20261119-WA0090_515fa8d2.jpg") || customPhoto.includes("IMG-20261118-WA0064_1__a6f87992.jpg") || customPhoto.includes("IMG-20261118-WA0079_956c97f7.jpg");
  const safeCustomPhoto = isLegacyBroken ? "" : customPhoto;
  return {
    ...baseSpec,
    name: customName || customShort || baseSpec.name,
    shortName: customShort || customName || baseSpec.shortName,
    eta: customEta || baseSpec.eta,
    baseFareAed: override && Number.isFinite(Number(override.baseFareAed)) ? Number(override.baseFareAed) : baseSpec.baseFareAed,
    perKmAed: override && Number.isFinite(Number(override.perKmAed)) ? Number(override.perKmAed) : baseSpec.perKmAed,
    photo: safeCustomPhoto || baseSpec.defaultPhoto,
    active: override ? override.active !== false : true
  };
}
function normalizeVehicleTypeId(raw, fallback = "pickup1ton") {
  const s = String(raw || "").trim().toLowerCase();
  if (!s) return fallback;
  if (s === "bike" || s.includes("bike") || s.includes("motor") || s.includes("scooter")) return "bike";
  if (s === "recovery" || s.includes("recovery") || s.includes("tow") || s.includes("flatbed")) {
    return "recovery";
  }
  if (s === "pickup15ton" || s === "pickup1_5ton" || s.includes("1.5") || s.includes("15ton") || s.includes("2 ton")) {
    return "pickup15ton";
  }
  if (s === "pickup3ton" || s.includes("3 ton") || s.includes("3ton") || s.includes("heavy")) {
    return "pickup3ton";
  }
  if (s === "pickup1ton" || s.includes("1 ton") || s.includes("1ton") || s.includes("pickup")) {
    return "pickup1ton";
  }
  if (s === "car" || s.includes("car") || s.includes("sedan") || s.includes("taxi") || s.includes("suv")) {
    return "car";
  }
  return fallback;
}
function calculateFareBreakdown(vehicleId, distanceKm, vatPct = 5, vehiclePricing) {
  const spec = getResolvedVehicleSpec(vehicleId, vehiclePricing);
  const safeKm = Math.max(0.5, Number(Number(distanceKm || 0).toFixed(1)));
  const safeVatPct = Math.max(0, Math.min(100, Number.isFinite(vatPct) ? vatPct : 5));
  const baseFare = spec.baseFareAed;
  const distanceCharge = Number((safeKm * spec.perKmAed).toFixed(2));
  const subtotal = baseFare + distanceCharge;
  const vatAmount = Number((subtotal * (safeVatPct / 100)).toFixed(2));
  const totalAmount = Number((subtotal + vatAmount).toFixed(2));
  return {
    spec,
    distanceKm: safeKm,
    baseFare,
    distanceCharge,
    vatPct: safeVatPct,
    vatAmount,
    totalAmount
  };
}
var KNOWN_PLACES = [
  {
    keywords: ["rashidiya 1 ajman", "al rashidiya 1 ajman", "rashidiya 1", "al rashidiya 1", "rashidaya 1"],
    lat: 25.3948,
    lng: 55.4428,
    name: "Al Rashidiya 1, Ajman, UAE",
    countryCode: "ae"
  },
  {
    keywords: ["rashidiya 2 ajman", "al rashidiya 2 ajman", "rashidiya 2", "al rashidiya 2", "rashidaya 2"],
    lat: 25.3979,
    lng: 55.4472,
    name: "Al Rashidiya 2, Ajman, UAE",
    countryCode: "ae"
  },
  {
    keywords: ["rashidiya 3 ajman", "al rashidiya 3 ajman", "rashidiya 3", "al rashidiya 3", "rashidaya 3"],
    lat: 25.4014,
    lng: 55.4519,
    name: "Al Rashidiya 3, Ajman, UAE",
    countryCode: "ae"
  },
  {
    keywords: ["al rashidiya dubai", "rashidiya dubai", "rashidiya metro", "rashidiya 1 dubai", "rashidiya", "rashidaya"],
    lat: 25.2286,
    lng: 55.3915,
    name: "Al Rashidiya, Dubai, UAE",
    countryCode: "ae"
  },
  {
    keywords: ["ras al khor 1", "ras alkhor 1", "ras al khor industrial 1", "ras al khor industrial area 1", "khor 1"],
    lat: 25.1742,
    lng: 55.3448,
    name: "Ras Al Khor Industrial Area 1, Dubai, UAE",
    countryCode: "ae"
  },
  {
    keywords: ["ras al khor 2", "ras alkhor 2", "ras al khor industrial 2", "ras al khor industrial area 2", "khor 2"],
    lat: 25.1778,
    lng: 55.3524,
    name: "Ras Al Khor Industrial Area 2, Dubai, UAE",
    countryCode: "ae"
  },
  {
    keywords: ["ras al khor 3", "ras alkhor 3", "ras al khor industrial 3", "ras al khor industrial area 3", "khor 3"],
    lat: 25.1825,
    lng: 55.3612,
    name: "Ras Al Khor Industrial Area 3, Dubai, UAE",
    countryCode: "ae"
  },
  { keywords: ["ras al khor", "ras alkhor"], lat: 25.1823, lng: 55.3468, name: "Ras Al Khor, Dubai, UAE", countryCode: "ae" },
  { keywords: ["al quoz 1", "quoz 1", "al quoz industrial 1"], lat: 25.1465, lng: 55.2392, name: "Al Quoz Industrial Area 1, Dubai, UAE", countryCode: "ae" },
  { keywords: ["al quoz 2", "quoz 2", "al quoz industrial 2"], lat: 25.1412, lng: 55.2335, name: "Al Quoz Industrial Area 2, Dubai, UAE", countryCode: "ae" },
  { keywords: ["al quoz 3", "al quoz", "quoz 3", "quoz", "al quoz industrial 3"], lat: 25.1342, lng: 55.2289, name: "Al Quoz Industrial Area 3, Dubai, UAE", countryCode: "ae" },
  { keywords: ["al quoz 4", "quoz 4", "al quoz industrial 4"], lat: 25.1268, lng: 55.2241, name: "Al Quoz Industrial Area 4, Dubai, UAE", countryCode: "ae" },
  { keywords: ["al nuaimiya 1", "nuaimiya 1", "nuaimiya ajman"], lat: 25.3906, lng: 55.4581, name: "Al Nuaimiya 1, Ajman, UAE", countryCode: "ae" },
  { keywords: ["al nuaimiya 2", "nuaimiya 2"], lat: 25.3951, lng: 55.4642, name: "Al Nuaimiya 2, Ajman, UAE", countryCode: "ae" },
  { keywords: ["al jurf", "al jurf industrial 1", "jurf 1", "jurf ajman"], lat: 25.4328, lng: 55.5234, name: "Al Jurf Industrial 1, Ajman, UAE", countryCode: "ae" },
  { keywords: ["al nahda 1", "nahda 1 dubai"], lat: 25.2914, lng: 55.3746, name: "Al Nahda 1, Dubai, UAE", countryCode: "ae" },
  { keywords: ["al nahda 2", "nahda 2 dubai"], lat: 25.2869, lng: 55.3834, name: "Al Nahda 2, Dubai, UAE", countryCode: "ae" },
  { keywords: ["al nahda sharjah", "nahda sharjah"], lat: 25.3016, lng: 55.3762, name: "Al Nahda, Sharjah, UAE", countryCode: "ae" },
  { keywords: ["international city", "dragon mart"], lat: 25.1636, lng: 55.4117, name: "International City, Dubai, UAE", countryCode: "ae" },
  { keywords: ["dubai silicon oasis", "silicon oasis", "dso"], lat: 25.1212, lng: 55.3773, name: "Dubai Silicon Oasis, Dubai, UAE", countryCode: "ae" },
  { keywords: ["dubai airport", "dxb", "terminal 1", "terminal 3"], lat: 25.2532, lng: 55.3657, name: "Dubai International Airport (DXB), Dubai, UAE", countryCode: "ae" },
  { keywords: ["jvc", "jumeirah village circle"], lat: 25.0554, lng: 55.2091, name: "Jumeirah Village Circle (JVC), Dubai, UAE", countryCode: "ae" },
  { keywords: ["al warqa 1", "warqa 1", "al warqa"], lat: 25.1897, lng: 55.4106, name: "Al Warqa 1, Dubai, UAE", countryCode: "ae" },
  { keywords: ["mirdif", "city centre mirdif"], lat: 25.2165, lng: 55.4198, name: "Mirdif, Dubai, UAE", countryCode: "ae" },
  { keywords: ["al karama", "karama"], lat: 25.2435, lng: 55.3036, name: "Al Karama, Dubai, UAE", countryCode: "ae" },
  { keywords: ["mussafah", "musaffah", "shabiya"], lat: 24.3519, lng: 54.5131, name: "Mussafah Shabiya 10, Abu Dhabi, UAE", countryCode: "ae" },
  { keywords: ["mussafah industrial", "m14", "m38"], lat: 24.3712, lng: 54.4865, name: "Mussafah Industrial Area, Abu Dhabi, UAE", countryCode: "ae" },
  { keywords: ["abu dhabi", "abudhabi", "reem", "corniche abu dhabi"], lat: 24.4539, lng: 54.3773, name: "Abu Dhabi Central, UAE", countryCode: "ae" },
  { keywords: ["sharjah", "al majaz", "majaz"], lat: 25.3463, lng: 55.4209, name: "Al Majaz, Sharjah, UAE", countryCode: "ae" },
  { keywords: ["deira", "al rigga"], lat: 25.2712, lng: 55.3292, name: "Al Rigga, Deira, Dubai, UAE", countryCode: "ae" },
  { keywords: ["bur dubai", "fahidi"], lat: 25.2528, lng: 55.2974, name: "Al Fahidi, Bur Dubai, UAE", countryCode: "ae" },
  { keywords: ["jebel ali"], lat: 24.9857, lng: 55.0273, name: "Jebel Ali Free Zone, Dubai, UAE", countryCode: "ae" },
  { keywords: ["marina", "jbr"], lat: 25.0805, lng: 55.1403, name: "Dubai Marina, UAE", countryCode: "ae" },
  { keywords: ["downtown", "burj", "business bay", "dubai mall"], lat: 25.1972, lng: 55.2744, name: "Downtown Dubai, UAE", countryCode: "ae" },
  { keywords: ["mall of the emirates", "al barsha", "barsha"], lat: 25.1181, lng: 55.2006, name: "Al Barsha, Dubai, UAE", countryCode: "ae" },
  { keywords: ["al ain"], lat: 24.2075, lng: 55.7447, name: "Al Ain Central, UAE", countryCode: "ae" },
  { keywords: ["ajman", "ajman corniche"], lat: 25.4052, lng: 55.5136, name: "Ajman Corniche, UAE", countryCode: "ae" },
  { keywords: ["ras al khaimah", "rak"], lat: 25.7895, lng: 55.9432, name: "Ras Al Khaimah, UAE", countryCode: "ae" },
  { keywords: ["fujairah"], lat: 25.1288, lng: 56.3265, name: "Fujairah City, UAE", countryCode: "ae" },
  { keywords: ["karachi", "clifton", "saddar"], lat: 24.8607, lng: 67.0011, name: "Saddar / Clifton, Karachi, Pakistan", countryCode: "pk" },
  { keywords: ["gulshan", "gulistan"], lat: 24.9204, lng: 67.0921, name: "Gulshan-e-Iqbal, Karachi, Pakistan", countryCode: "pk" },
  { keywords: ["lahore", "gulberg"], lat: 31.5204, lng: 74.3587, name: "Gulberg III, Lahore, Pakistan", countryCode: "pk" },
  { keywords: ["dha lahore", "model town"], lat: 31.4697, lng: 74.4106, name: "DHA Phase 5, Lahore, Pakistan", countryCode: "pk" },
  { keywords: ["islamabad", "rawalpindi"], lat: 33.6844, lng: 73.0479, name: "Blue Area, Islamabad, Pakistan", countryCode: "pk" },
  { keywords: ["mumbai", "bandra", "andheri"], lat: 19.076, lng: 72.8777, name: "Bandra West, Mumbai, India", countryCode: "in" },
  { keywords: ["navi mumbai", "thane"], lat: 19.2183, lng: 72.9781, name: "Thane West, Mumbai, India", countryCode: "in" },
  { keywords: ["delhi", "connaught", "gurugram"], lat: 28.6139, lng: 77.209, name: "Connaught Place, New Delhi, India", countryCode: "in" },
  { keywords: ["riyadh", "olaya"], lat: 24.7136, lng: 46.6753, name: "Al Olaya, Riyadh, Saudi Arabia", countryCode: "sa" },
  { keywords: ["jeddah", "al balad"], lat: 21.4858, lng: 39.1925, name: "Al Hamra, Jeddah, Saudi Arabia", countryCode: "sa" },
  { keywords: ["doha", "west bay"], lat: 25.2854, lng: 51.531, name: "West Bay, Doha, Qatar", countryCode: "qa" },
  { keywords: ["muscat", "ruwi"], lat: 23.588, lng: 58.3829, name: "Al Khuwair, Muscat, Oman", countryCode: "om" },
  { keywords: ["kuwait city", "salmiya"], lat: 29.3759, lng: 47.9774, name: "Kuwait City, Kuwait", countryCode: "kw" },
  { keywords: ["manama", "riffa"], lat: 26.2285, lng: 50.586, name: "Diplomatic Area, Manama, Bahrain", countryCode: "bh" },
  { keywords: ["dhaka", "gulshan dhaka"], lat: 23.8103, lng: 90.4125, name: "Gulshan, Dhaka, Bangladesh", countryCode: "bd" },
  { keywords: ["manila", "makati"], lat: 14.5995, lng: 120.9842, name: "Makati, Metro Manila, Philippines", countryCode: "ph" },
  { keywords: ["cairo", "giza"], lat: 30.0444, lng: 31.2357, name: "Downtown Cairo, Egypt", countryCode: "eg" },
  { keywords: ["london", "westminster"], lat: 51.5072, lng: -0.1276, name: "Westminster, London, UK", countryCode: "gb" },
  { keywords: ["new york", "manhattan"], lat: 40.7128, lng: -74.006, name: "Midtown Manhattan, New York, USA", countryCode: "us" }
];
function normalizePlaceQuery(raw) {
  return raw.toLowerCase().replace(/rashidaya/g, "rashidiya").replace(/alkhor/g, "al khor").replace(/musaffah/g, "mussafah").replace(/[,._-]+/g, " ").replace(/\s+/g, " ").trim();
}
function matchKnownPlaces(query, countryCode, limit = 10) {
  const cc = (countryCode || "").trim().toLowerCase();
  const normQ = normalizePlaceQuery(query);
  const tokens = normQ ? normQ.split(" ").filter(Boolean) : [];
  const pool = [...KNOWN_PLACES].sort((a, b) => {
    const aMatch = cc && a.countryCode === cc ? 0 : 1;
    const bMatch = cc && b.countryCode === cc ? 0 : 1;
    return aMatch - bMatch;
  });
  if (tokens.length === 0) {
    return (cc ? pool.filter((p) => p.countryCode === cc) : pool).slice(0, limit);
  }
  const scored = [];
  for (const place of pool) {
    const haystack = normalizePlaceQuery(`${place.name} ${place.keywords.join(" ")}`);
    const allTokensMatch = tokens.every((t) => haystack.includes(t));
    if (!allTokensMatch) {
      const exactSub = place.name.toLowerCase().includes(query.trim().toLowerCase()) || place.keywords.some((kw) => kw.includes(normQ) || normQ.includes(kw));
      if (!exactSub) continue;
    }
    let score = cc && place.countryCode === cc ? 20 : 0;
    const normName = normalizePlaceQuery(place.name);
    if (normName.startsWith(normQ)) score += 50;
    if (normName.includes(normQ)) score += 30;
    if (place.keywords.some((kw) => normalizePlaceQuery(kw) === normQ)) score += 45;
    if (allTokensMatch) score += 25 + tokens.length * 5;
    scored.push({ place, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.place);
}
function resolvePlaceCoords(address) {
  const lower = address.toLowerCase();
  const coordMatch = address.match(/(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/);
  if (coordMatch) {
    const lat = Number(coordMatch[1]);
    const lng = Number(coordMatch[2]);
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      return { lat, lng };
    }
  }
  const matched = matchKnownPlaces(address, void 0, 1);
  if (matched.length > 0) {
    return { lat: matched[0].lat, lng: matched[0].lng };
  }
  for (const place of KNOWN_PLACES) {
    if (place.keywords.some((kw) => lower.includes(kw))) {
      return { lat: place.lat, lng: place.lng };
    }
  }
  let h = 0;
  for (let i = 0; i < lower.length; i++) {
    h = (h * 31 + lower.charCodeAt(i)) % 1e4;
  }
  const latOffset = (h % 180 - 90) * 4e-3;
  const lngOffset = (Math.floor(h / 100) % 180 - 90) * 5e-3;
  return {
    lat: Number((25.15 + latOffset).toFixed(4)),
    lng: Number((55.27 + lngOffset).toFixed(4))
  };
}
function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}
function describeCoordsNearby(lat, lng) {
  let closest = null;
  let bestDist = Infinity;
  for (const place of KNOWN_PLACES) {
    const d = haversineKm(lat, lng, place.lat, place.lng);
    if (d < bestDist) {
      bestDist = d;
      closest = place;
    }
  }
  const coordsStr = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  if (closest && bestDist <= 35) {
    return `Pin near ${closest.name} (${coordsStr})`;
  }
  return `Pinned Location (${coordsStr})`;
}
function estimateRouteFromCoords(pickupCoords, dropoffCoords, pickupLabel = "", dropoffLabel = "") {
  const lowerP = pickupLabel.toLowerCase();
  const lowerD = dropoffLabel.toLowerCase();
  const straight = haversineKm(pickupCoords.lat, pickupCoords.lng, dropoffCoords.lat, dropoffCoords.lng);
  let roadKm;
  if (lowerP.includes("quoz") && lowerD.includes("mussafah")) {
    roadKm = 135;
  } else if ((lowerP.includes("quoz") || lowerP.includes("khor") || lowerP.includes("dubai")) && lowerD.includes("sharjah")) {
    roadKm = 30;
  } else {
    roadKm = Math.max(1.2, Number((straight * 1.26).toFixed(1)));
  }
  const durationMins = Math.max(5, Math.round(roadKm * 0.85 + 6));
  const midLat = (pickupCoords.lat + dropoffCoords.lat) / 2 + (dropoffCoords.lng - pickupCoords.lng) * 0.04;
  const midLng = (pickupCoords.lng + dropoffCoords.lng) / 2 - (dropoffCoords.lat - pickupCoords.lat) * 0.04;
  return {
    distanceKm: roadKm,
    durationMins,
    pickupCoords,
    dropoffCoords,
    routePath: [pickupCoords, { lat: midLat, lng: midLng }, dropoffCoords]
  };
}
var LANGUAGE_OPTIONS = [
  { code: "en", flag: "\u{1F1EC}\u{1F1E7}", label: "English", nativeName: "English" },
  { code: "ar", flag: "\u{1F1E6}\u{1F1EA}", label: "Arabic", nativeName: "\u0627\u0644\u0639\u0631\u0628\u064A\u0629", rtl: true },
  { code: "ur", flag: "\u{1F1F5}\u{1F1F0}", label: "Urdu", nativeName: "\u0627\u0631\u062F\u0648", rtl: true },
  { code: "ur_roman", flag: "\u{1F1F5}\u{1F1F0}", label: "Roman Urdu", nativeName: "Roman Urdu" },
  { code: "hi", flag: "\u{1F1EE}\u{1F1F3}", label: "Hindi", nativeName: "\u0939\u093F\u0928\u094D\u0926\u0940" },
  { code: "bn", flag: "\u{1F1E7}\u{1F1E9}", label: "Bengali", nativeName: "\u09AC\u09BE\u0982\u09B2\u09BE" },
  { code: "tl", flag: "\u{1F1F5}\u{1F1ED}", label: "Tagalog", nativeName: "Tagalog" },
  { code: "ml", flag: "\u{1F1EE}\u{1F1F3}", label: "Malayalam", nativeName: "\u0D2E\u0D32\u0D2F\u0D3E\u0D33\u0D02" },
  { code: "ta", flag: "\u{1F1EE}\u{1F1F3}", label: "Tamil", nativeName: "\u0BA4\u0BAE\u0BBF\u0BB4\u0BCD" },
  { code: "fa", flag: "\u{1F1EE}\u{1F1F7}", label: "Persian", nativeName: "\u0641\u0627\u0631\u0633\u06CC", rtl: true },
  { code: "tr", flag: "\u{1F1F9}\u{1F1F7}", label: "Turkish", nativeName: "T\xFCrk\xE7e" },
  { code: "fr", flag: "\u{1F1EB}\u{1F1F7}", label: "French", nativeName: "Fran\xE7ais" },
  { code: "es", flag: "\u{1F1EA}\u{1F1F8}", label: "Spanish", nativeName: "Espa\xF1ol" },
  { code: "ru", flag: "\u{1F1F7}\u{1F1FA}", label: "Russian", nativeName: "\u0420\u0443\u0441\u0441\u043A\u0438\u0439" },
  { code: "zh", flag: "\u{1F1E8}\u{1F1F3}", label: "Chinese", nativeName: "\u4E2D\u6587" }
];
var VALID_LANGUAGE_CODES = LANGUAGE_OPTIONS.map((l) => l.code);
var EN_STRINGS = {
  appTagline: "Smart Choice Service",
  iAmCustomer: "I AM CUSTOMER",
  iAmDriver: "I AM DRIVER",
  loginExisting: "Login Existing User",
  createAccount: "Create Account",
  selectCountry: "Country & Currency (195+ Countries)",
  appLanguage: "App Language",
  enterMobile: "Enter Mobile Number",
  verifyOtpLogin: "Verify OTP & Login",
  bookRouteTitle: "Where Are You Sending Cargo?",
  checkPriceFirst: "Live Fare Estimate",
  pickupLabel: "Pickup Location",
  dropoffLabel: "Drop-off Location",
  distance: "Distance",
  estimatedTime: "Estimated Time",
  chooseVehicle: "Choose Vehicle",
  bookingPayment: "Booking & Payment",
  paymentMethod: "Payment Method",
  cashPayment: "Cash Payment \u2014 Pay Cash to Driver on Delivery",
  cardPayment: "Card Payment (Saved Cards)",
  applePay: "Apple Pay",
  walletPay: "SMART DRIVE Wallet / Bank",
  bookNow: "Book SMART DRIVE Now",
  whatYouCanSend: "What You Can Send",
  myOrders: "My Orders",
  myProfile: "My Profile",
  myWalletBonus: "My Wallet & Bonus",
  walletBalance: "Wallet Balance",
  customerBonus: "Customer Bonus",
  totalWithdrawable: "Total Withdrawable",
  withdrawBtn: "WITHDRAW",
  withdrawHistory: "Withdraw History",
  driverWallet: "Driver Wallet & Earnings",
  withdrawToBank: "WITHDRAW TO BANK",
  liveTracking: "Live Map & Tracking",
  orderDetails: "Order Details",
  navHome: "Home",
  navMap: "Map",
  navChat: "Chat",
  navOrders: "Order List",
  navWallet: "Wallet",
  navAccount: "Account",
  cashInHand: "Total Cash In Hand",
  depositToCompany: "Deposit to Company",
  driverPortal: "Driver Portal",
  acceptOrder: "ACCEPT ORDER \u2713",
  declineOrder: "DECLINE \u2715",
  markDelivered: "MARK ORDER DELIVERED \u2713",
  chatGallery: "Gallery",
  chatCamera: "Camera",
  chatLiveGps: "Live GPS",
  chatQuickMsgs: "Quick Messages",
  openLiveMapTracking: "OPEN LIVE ROUTE MAP TRACKING",
  pendingAdminApproval: "Admin Approval Pending",
  vatLabel: "VAT"
};
var TRANSLATIONS = {
  en: EN_STRINGS,
  ar: {
    ...EN_STRINGS,
    appTagline: "\u0633\u0645\u0627\u0631\u062A \u062A\u0634\u0648\u064A\u0633 \u0633\u064A\u0631\u0641\u0633",
    iAmCustomer: "\u0623\u0646\u0627 \u0639\u0645\u064A\u0644",
    iAmDriver: "\u0623\u0646\u0627 \u0633\u0627\u0626\u0642",
    loginExisting: "\u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062F\u062E\u0648\u0644",
    createAccount: "\u0625\u0646\u0634\u0627\u0621 \u062D\u0633\u0627\u0628",
    selectCountry: "\u0627\u0644\u062F\u0648\u0644\u0629 \u0648\u0627\u0644\u0639\u0645\u0644\u0629 (+195 \u062F\u0648\u0644\u0629)",
    appLanguage: "\u0644\u063A\u0629 \u0627\u0644\u062A\u0637\u0628\u064A\u0642",
    enterMobile: "\u0623\u062F\u062E\u0644 \u0631\u0642\u0645 \u0627\u0644\u062C\u0648\u0627\u0644",
    verifyOtpLogin: "\u062A\u0623\u0643\u064A\u062F \u0627\u0644\u0631\u0645\u0632 \u0648\u0627\u0644\u062F\u062E\u0648\u0644",
    bookRouteTitle: "\u0625\u0644\u0649 \u0623\u064A\u0646 \u062A\u0631\u0633\u0644 \u0627\u0644\u0634\u062D\u0646\u0629\u061F",
    checkPriceFirst: "\u062D\u0627\u0633\u0628\u0629 \u0627\u0644\u0633\u0639\u0631 \u0627\u0644\u0645\u0628\u0627\u0634\u0631\u0629",
    pickupLabel: "\u0645\u0648\u0642\u0639 \u0627\u0644\u0627\u0633\u062A\u0644\u0627\u0645",
    dropoffLabel: "\u0645\u0648\u0642\u0639 \u0627\u0644\u062A\u0633\u0644\u064A\u0645",
    distance: "\u0627\u0644\u0645\u0633\u0627\u0641\u0629",
    estimatedTime: "\u0627\u0644\u0648\u0642\u062A \u0627\u0644\u0645\u062A\u0648\u0642\u0639",
    chooseVehicle: "\u0627\u062E\u062A\u0631 \u0627\u0644\u0645\u0631\u0643\u0628\u0629",
    bookingPayment: "\u0627\u0644\u062D\u062C\u0632 \u0648\u0627\u0644\u062F\u0641\u0639",
    paymentMethod: "\u0637\u0631\u064A\u0642\u0629 \u0627\u0644\u062F\u0641\u0639",
    cashPayment: "\u0627\u0644\u062F\u0641\u0639 \u0646\u0642\u062F\u0627\u064B \u2014 \u0627\u062F\u0641\u0639 \u0643\u0627\u0634 \u0644\u0644\u0633\u0627\u0626\u0642 \u0639\u0646\u062F \u0627\u0644\u062A\u0633\u0644\u064A\u0645",
    cardPayment: "\u0627\u0644\u062F\u0641\u0639 \u0628\u0627\u0644\u0628\u0637\u0627\u0642\u0629 (\u0627\u0644\u0628\u0637\u0627\u0642\u0627\u062A \u0627\u0644\u0645\u062D\u0641\u0648\u0638\u0629)",
    applePay: "\u0622\u0628\u0644 \u0628\u0627\u064A",
    walletPay: "\u0645\u062D\u0641\u0638\u0629 \u0633\u0645\u0627\u0631\u062A \u062F\u0631\u0627\u064A\u0641 / \u0627\u0644\u0628\u0646\u0643",
    bookNow: "\u0627\u062D\u062C\u0632 \u0633\u0645\u0627\u0631\u062A \u062F\u0631\u0627\u064A\u0641 \u0627\u0644\u0622\u0646",
    whatYouCanSend: "\u0645\u0627\u0630\u0627 \u064A\u0645\u0643\u0646\u0643 \u0623\u0646 \u062A\u0631\u0633\u0644",
    myOrders: "\u0637\u0644\u0628\u0627\u062A\u064A",
    myProfile: "\u0645\u0644\u0641\u064A \u0627\u0644\u0634\u062E\u0635\u064A",
    myWalletBonus: "\u0645\u062D\u0641\u0638\u062A\u064A \u0648\u0627\u0644\u0645\u0643\u0627\u0641\u0622\u062A",
    walletBalance: "\u0631\u0635\u064A\u062F \u0627\u0644\u0645\u062D\u0641\u0638\u0629",
    customerBonus: "\u0645\u0643\u0627\u0641\u0623\u0629 \u0627\u0644\u0639\u0645\u064A\u0644",
    totalWithdrawable: "\u0627\u0644\u0631\u0635\u064A\u062F \u0627\u0644\u0642\u0627\u0628\u0644 \u0644\u0644\u0633\u062D\u0628",
    withdrawBtn: "\u0633\u062D\u0628 \u0627\u0644\u0631\u0635\u064A\u062F",
    withdrawHistory: "\u0633\u062C\u0644 \u0627\u0644\u0633\u062D\u0628",
    driverWallet: "\u0645\u062D\u0641\u0638\u0629 \u0627\u0644\u0633\u0627\u0626\u0642 \u0648\u0627\u0644\u0623\u0631\u0628\u0627\u062D",
    withdrawToBank: "\u0633\u062D\u0628 \u0625\u0644\u0649 \u0627\u0644\u0628\u0646\u0643",
    liveTracking: "\u0627\u0644\u062E\u0631\u064A\u0637\u0629 \u0648\u0627\u0644\u062A\u062A\u0628\u0639 \u0627\u0644\u0645\u0628\u0627\u0634\u0631",
    orderDetails: "\u062A\u0641\u0627\u0635\u064A\u0644 \u0627\u0644\u0637\u0644\u0628",
    navHome: "\u0627\u0644\u0631\u0626\u064A\u0633\u064A\u0629",
    navMap: "\u0627\u0644\u062E\u0631\u064A\u0637\u0629",
    navChat: "\u0627\u0644\u0645\u062D\u0627\u062F\u062B\u0629",
    navOrders: "\u0627\u0644\u0637\u0644\u0628\u0627\u062A",
    navWallet: "\u0627\u0644\u0645\u062D\u0641\u0638\u0629",
    navAccount: "\u0627\u0644\u062D\u0633\u0627\u0628",
    cashInHand: "\u0625\u062C\u0645\u0627\u0644\u064A \u0627\u0644\u0646\u0642\u062F \u0628\u0627\u0644\u064A\u062F",
    depositToCompany: "\u0625\u064A\u062F\u0627\u0639 \u0644\u0644\u0634\u0631\u0643\u0629",
    driverPortal: "\u0628\u0648\u0627\u0628\u0629 \u0627\u0644\u0633\u0627\u0626\u0642",
    acceptOrder: "\u0642\u0628\u0648\u0644 \u0627\u0644\u0637\u0644\u0628 \u2713",
    declineOrder: "\u0631\u0641\u0636 \u2715",
    markDelivered: "\u062A\u0645 \u0627\u0644\u062A\u0633\u0644\u064A\u0645 \u2713",
    chatGallery: "\u0627\u0644\u0645\u0639\u0631\u0636",
    chatCamera: "\u0627\u0644\u0643\u0627\u0645\u064A\u0631\u0627",
    chatLiveGps: "\u0645\u0648\u0642\u0639 GPS",
    chatQuickMsgs: "\u0631\u0633\u0627\u0626\u0644 \u0633\u0631\u064A\u0639\u0629",
    openLiveMapTracking: "\u0641\u062A\u062D \u062A\u062A\u0628\u0639 \u0627\u0644\u0645\u0633\u0627\u0631 \u0627\u0644\u0645\u0628\u0627\u0634\u0631",
    pendingAdminApproval: "\u0628\u0627\u0646\u062A\u0638\u0627\u0631 \u0645\u0648\u0627\u0641\u0642\u0629 \u0627\u0644\u0625\u062F\u0627\u0631\u0629",
    vatLabel: "\u0636\u0631\u064A\u0628\u0629"
  },
  ur: {
    ...EN_STRINGS,
    appTagline: "\u0633\u0645\u0627\u0631\u0679 \u0686\u0648\u0627\u0626\u0633 \u0633\u0631\u0648\u0633",
    iAmCustomer: "\u0645\u06CC\u06BA \u06A9\u0633\u0679\u0645\u0631 \u06C1\u0648\u06BA",
    iAmDriver: "\u0645\u06CC\u06BA \u0688\u0631\u0627\u0626\u06CC\u0648\u0631 \u06C1\u0648\u06BA",
    loginExisting: "\u0644\u0627\u06AF \u0627\u0646 \u06A9\u0631\u06CC\u06BA",
    createAccount: "\u0646\u06CC\u0627 \u0627\u06A9\u0627\u0624\u0646\u0679 \u0628\u0646\u0627\u0626\u06CC\u06BA",
    selectCountry: "\u0645\u0644\u06A9 \u0627\u0648\u0631 \u06A9\u0631\u0646\u0633\u06CC \u0645\u0646\u062A\u062E\u0628 \u06A9\u0631\u06CC\u06BA (+195 \u0645\u0645\u0627\u0644\u06A9)",
    appLanguage: "\u0627\u06CC\u067E \u06A9\u06CC \u0632\u0628\u0627\u0646",
    enterMobile: "\u0645\u0648\u0628\u0627\u0626\u0644 \u0646\u0645\u0628\u0631 \u062F\u0631\u062C \u06A9\u0631\u06CC\u06BA",
    verifyOtpLogin: "\u0627\u0648 \u0679\u06CC \u067E\u06CC \u062A\u0635\u062F\u06CC\u0642 \u0627\u0648\u0631 \u0644\u0627\u06AF \u0627\u0646",
    bookRouteTitle: "\u0633\u0627\u0645\u0627\u0646 \u06A9\u06C1\u0627\u06BA \u0633\u06D2 \u06A9\u06C1\u0627\u06BA \u0628\u06BE\u06CC\u062C\u0646\u0627 \u06C1\u06D2\u061F",
    checkPriceFirst: "\u0644\u0627\u0626\u06CC\u0648 \u06A9\u0631\u0627\u06CC\u06C1 \u062F\u06CC\u06A9\u06BE\u06CC\u06BA",
    pickupLabel: "\u0633\u0627\u0645\u0627\u0646 \u0627\u0679\u06BE\u0627\u0646\u06D2 \u06A9\u06CC \u062C\u06AF\u06C1 (\u067E\u06A9 \u0627\u067E)",
    dropoffLabel: "\u0633\u0627\u0645\u0627\u0646 \u067E\u06C1\u0646\u0686\u0627\u0646\u06D2 \u06A9\u06CC \u062C\u06AF\u06C1 (\u0688\u0631\u0627\u067E)",
    distance: "\u06A9\u0644 \u0641\u0627\u0635\u0644\u06C1",
    estimatedTime: "\u0645\u062A\u0648\u0642\u0639 \u0648\u0642\u062A",
    chooseVehicle: "\u06AF\u0627\u0691\u06CC \u0645\u0646\u062A\u062E\u0628 \u06A9\u0631\u06CC\u06BA",
    bookingPayment: "\u0628\u06A9\u0646\u06AF \u0627\u0648\u0631 \u0627\u062F\u0627\u0626\u06CC\u06AF\u06CC",
    paymentMethod: "\u0627\u062F\u0627\u0626\u06CC\u06AF\u06CC \u06A9\u0627 \u0637\u0631\u06CC\u0642\u06C1",
    cashPayment: "\u06A9\u06CC\u0634 \u0627\u062F\u0627\u0626\u06CC\u06AF\u06CC \u2014 \u0688\u0631\u0627\u0626\u06CC\u0648\u0631 \u06A9\u0648 \u0645\u0648\u0642\u0639 \u067E\u0631 \u06A9\u06CC\u0634 \u062F\u06CC\u06BA",
    cardPayment: "\u06A9\u0627\u0631\u0688 \u0627\u062F\u0627\u0626\u06CC\u06AF\u06CC (\u0645\u062D\u0641\u0648\u0638 \u06A9\u0627\u0631\u0688\u0632)",
    applePay: "\u0627\u06CC\u067E\u0644 \u067E\u06D2",
    walletPay: "\u0633\u0645\u0627\u0631\u0679 \u0688\u0631\u0627\u0626\u06CC\u0648 \u0648\u0627\u0644\u0679 / \u0628\u06CC\u0646\u06A9",
    bookNow: "\u0627\u0628\u06BE\u06CC \u0633\u0645\u0627\u0631\u0679 \u0688\u0631\u0627\u0626\u06CC\u0648 \u0628\u06A9 \u06A9\u0631\u06CC\u06BA",
    whatYouCanSend: "\u0622\u067E \u06A9\u06CC\u0627 \u06A9\u06CC\u0627 \u0628\u06BE\u06CC\u062C \u0633\u06A9\u062A\u06D2 \u06C1\u06CC\u06BA\u061F",
    myOrders: "\u0645\u06CC\u0631\u06D2 \u0622\u0631\u0688\u0631\u0632",
    myProfile: "\u0645\u06CC\u0631\u06CC \u067E\u0631\u0648\u0641\u0627\u0626\u0644",
    myWalletBonus: "\u0645\u06CC\u0631\u0627 \u0648\u0627\u0644\u0679 \u0627\u0648\u0631 \u0628\u0648\u0646\u0633",
    walletBalance: "\u0648\u0627\u0644\u0679 \u0628\u06CC\u0644\u0646\u0633",
    customerBonus: "\u06A9\u0633\u0679\u0645\u0631 \u0628\u0648\u0646\u0633",
    totalWithdrawable: "\u0646\u06A9\u0627\u0644\u0646\u06D2 \u06A9\u06D2 \u0642\u0627\u0628\u0644 \u0631\u0642\u0645",
    withdrawBtn: "\u0631\u0642\u0645 \u0646\u06A9\u0627\u0644\u06CC\u06BA (WITHDRAW)",
    withdrawHistory: "\u0631\u0642\u0645 \u0646\u06A9\u0627\u0644\u0646\u06D2 \u06A9\u06CC \u062A\u0641\u0635\u06CC\u0644",
    driverWallet: "\u0688\u0631\u0627\u0626\u06CC\u0648\u0631 \u0648\u0627\u0644\u0679 \u0627\u0648\u0631 \u06A9\u0645\u0627\u0626\u06CC",
    withdrawToBank: "\u0628\u06CC\u0646\u06A9 \u0645\u06CC\u06BA \u0631\u0642\u0645 \u0646\u06A9\u0627\u0644\u06CC\u06BA",
    liveTracking: "\u0644\u0627\u0626\u06CC\u0648 \u0645\u06CC\u067E \u0627\u0648\u0631 \u0679\u0631\u06CC\u06A9\u0646\u06AF",
    orderDetails: "\u0622\u0631\u0688\u0631 \u06A9\u06CC \u062A\u0641\u0635\u06CC\u0644\u0627\u062A",
    navHome: "\u06C1\u0648\u0645",
    navMap: "\u0645\u06CC\u067E",
    navChat: "\u0686\u06CC\u0679",
    navOrders: "\u0622\u0631\u0688\u0631\u0632",
    navWallet: "\u0648\u0627\u0644\u0679",
    navAccount: "\u0627\u06A9\u0627\u0624\u0646\u0679",
    cashInHand: "\u06A9\u0644 \u0646\u0642\u062F \u0631\u0642\u0645 \u06C1\u0627\u062A\u06BE \u0645\u06CC\u06BA",
    depositToCompany: "\u06A9\u0645\u067E\u0646\u06CC \u0645\u06CC\u06BA \u062C\u0645\u0639 \u06A9\u0631\u0648\u0627\u0626\u06CC\u06BA",
    driverPortal: "\u0688\u0631\u0627\u0626\u06CC\u0648\u0631 \u067E\u0648\u0631\u0679\u0644",
    acceptOrder: "\u0622\u0631\u0688\u0631 \u0642\u0628\u0648\u0644 \u06A9\u0631\u06CC\u06BA \u2713",
    declineOrder: "\u0645\u0633\u062A\u0631\u062F \u06A9\u0631\u06CC\u06BA \u2715",
    markDelivered: "\u0622\u0631\u0688\u0631 \u0688\u06CC\u0644\u06CC\u0648\u0631 \u06C1\u0648 \u06AF\u06CC\u0627 \u2713",
    chatGallery: "\u06AF\u06CC\u0644\u0631\u06CC",
    chatCamera: "\u06A9\u06CC\u0645\u0631\u06C1",
    chatLiveGps: "\u0644\u0627\u0626\u06CC\u0648 GPS",
    chatQuickMsgs: "\u0641\u0648\u0631\u06CC \u067E\u06CC\u063A\u0627\u0645\u0627\u062A",
    openLiveMapTracking: "\u0644\u0627\u0626\u06CC\u0648 \u0631\u0648\u0679 \u0645\u06CC\u067E \u06A9\u06BE\u0648\u0644\u06CC\u06BA",
    pendingAdminApproval: "\u0627\u06CC\u0688\u0645\u0646 \u06A9\u06CC \u0645\u0646\u0638\u0648\u0631\u06CC \u0632\u06CC\u0631 \u0627\u0644\u062A\u0648\u0627\u0621 \u06C1\u06D2",
    vatLabel: "\u0648\u06CC\u0679"
  },
  ur_roman: {
    ...EN_STRINGS,
    appTagline: "Smart Choice Service",
    iAmCustomer: "Main Customer Hoon",
    iAmDriver: "Main Driver Hoon",
    loginExisting: "Login Karein",
    createAccount: "Naya Account Banayein",
    selectCountry: "Country aur Currency Chunein (+195 Countries)",
    appLanguage: "App Ki Language",
    enterMobile: "Mobile Number Likhein",
    verifyOtpLogin: "OTP Verify Karein aur Login Karein",
    bookRouteTitle: "Saman Kahan Bhejna Hai?",
    checkPriceFirst: "Live Kiraya Dekhein",
    pickupLabel: "Pickup Jagah",
    dropoffLabel: "Drop-off Jagah",
    distance: "Faasla",
    estimatedTime: "Mutawaqqe Waqt",
    chooseVehicle: "Gaari Chunein",
    bookingPayment: "Booking aur Payment",
    paymentMethod: "Payment Ka Tariqa",
    cashPayment: "Cash Payment \u2014 Delivery Par Driver Ko Cash Dein",
    cardPayment: "Card Payment (Mahfooz Cards)",
    applePay: "Apple Pay",
    walletPay: "SMART DRIVE Wallet / Bank",
    bookNow: "Abhi SMART DRIVE Book Karein",
    whatYouCanSend: "Aap Kya Kya Bhej Sakte Hain?",
    myOrders: "Mere Orders",
    myProfile: "Meri Profile",
    myWalletBonus: "Mera Wallet aur Bonus",
    walletBalance: "Wallet Balance",
    customerBonus: "Customer Bonus",
    totalWithdrawable: "Nikalne Ke Qabil Raqam",
    withdrawBtn: "PAISE NIKALEIN",
    withdrawHistory: "Withdraw History",
    driverWallet: "Driver Wallet aur Kamai",
    withdrawToBank: "BANK MEIN NIKALEIN",
    liveTracking: "Live Map aur Tracking",
    orderDetails: "Order Ki Tafseel",
    navHome: "Home",
    navMap: "Map",
    navChat: "Chat",
    navOrders: "Orders",
    navWallet: "Wallet",
    navAccount: "Account",
    cashInHand: "Haath Mein Kul Cash",
    depositToCompany: "Company Mein Jama Karein",
    driverPortal: "Driver Portal",
    acceptOrder: "Order Qabool Karein \u2713",
    declineOrder: "Inkaar Karein \u2715",
    markDelivered: "Deliver Ho Gaya \u2713",
    chatGallery: "Gallery",
    chatCamera: "Camera",
    chatLiveGps: "Live GPS",
    chatQuickMsgs: "Fauri Paighamat",
    openLiveMapTracking: "Live Route Map Kholen",
    pendingAdminApproval: "Admin Approval Baaqi Hai",
    vatLabel: "VAT"
  },
  hi: {
    ...EN_STRINGS,
    appTagline: "\u0938\u094D\u092E\u093E\u0930\u094D\u091F \u091A\u0949\u0907\u0938 \u0938\u0930\u094D\u0935\u093F\u0938",
    iAmCustomer: "\u092E\u0948\u0902 \u0917\u094D\u0930\u093E\u0939\u0915 \u0939\u0942\u0901",
    iAmDriver: "\u092E\u0948\u0902 \u0921\u094D\u0930\u093E\u0907\u0935\u0930 \u0939\u0942\u0901",
    loginExisting: "\u0932\u0949\u0917\u093F\u0928 \u0915\u0930\u0947\u0902",
    createAccount: "\u0928\u092F\u093E \u0916\u093E\u0924\u093E \u092C\u0928\u093E\u090F\u0902",
    selectCountry: "\u0926\u0947\u0936 \u0914\u0930 \u092E\u0941\u0926\u094D\u0930\u093E (195+ \u0926\u0947\u0936)",
    appLanguage: "\u0910\u092A \u0915\u0940 \u092D\u093E\u0937\u093E",
    enterMobile: "\u092E\u094B\u092C\u093E\u0907\u0932 \u0928\u0902\u092C\u0930 \u0926\u0930\u094D\u091C \u0915\u0930\u0947\u0902",
    verifyOtpLogin: "OTP \u0938\u0924\u094D\u092F\u093E\u092A\u093F\u0924 \u0915\u0930\u0947\u0902",
    bookRouteTitle: "\u0938\u093E\u092E\u093E\u0928 \u0915\u0939\u093E\u0901 \u092D\u0947\u091C\u0928\u093E \u0939\u0948?",
    checkPriceFirst: "\u0932\u093E\u0907\u0935 \u0915\u093F\u0930\u093E\u092F\u093E",
    pickupLabel: "\u092A\u093F\u0915\u0905\u092A \u0938\u094D\u0925\u093E\u0928",
    dropoffLabel: "\u0921\u094D\u0930\u0949\u092A \u0938\u094D\u0925\u093E\u0928",
    distance: "\u0926\u0942\u0930\u0940",
    estimatedTime: "\u0905\u0928\u0941\u092E\u093E\u0928\u093F\u0924 \u0938\u092E\u092F",
    chooseVehicle: "\u0935\u093E\u0939\u0928 \u091A\u0941\u0928\u0947\u0902",
    bookingPayment: "\u092C\u0941\u0915\u093F\u0902\u0917 \u0914\u0930 \u092D\u0941\u0917\u0924\u093E\u0928",
    paymentMethod: "\u092D\u0941\u0917\u0924\u093E\u0928 \u0915\u093E \u0924\u0930\u0940\u0915\u093E",
    cashPayment: "\u0915\u0948\u0936 \u092D\u0941\u0917\u0924\u093E\u0928 \u2014 \u0921\u093F\u0932\u0940\u0935\u0930\u0940 \u092A\u0930 \u0921\u094D\u0930\u093E\u0907\u0935\u0930 \u0915\u094B \u0926\u0947\u0902",
    cardPayment: "\u0915\u093E\u0930\u094D\u0921 \u092D\u0941\u0917\u0924\u093E\u0928",
    applePay: "\u0910\u092A\u094D\u092A\u0932 \u092A\u0947",
    walletPay: "\u0938\u094D\u092E\u093E\u0930\u094D\u091F \u0921\u094D\u0930\u093E\u0907\u0935 \u0935\u0949\u0932\u0947\u091F",
    bookNow: "\u0905\u092D\u0940 \u092C\u0941\u0915 \u0915\u0930\u0947\u0902",
    whatYouCanSend: "\u0906\u092A \u0915\u094D\u092F\u093E \u092D\u0947\u091C \u0938\u0915\u0924\u0947 \u0939\u0948\u0902",
    myOrders: "\u092E\u0947\u0930\u0947 \u0911\u0930\u094D\u0921\u0930",
    myProfile: "\u092E\u0947\u0930\u0940 \u092A\u094D\u0930\u094B\u092B\u093C\u093E\u0907\u0932",
    myWalletBonus: "\u092E\u0947\u0930\u093E \u0935\u0949\u0932\u0947\u091F \u0914\u0930 \u092C\u094B\u0928\u0938",
    walletBalance: "\u0935\u0949\u0932\u0947\u091F \u092C\u0948\u0932\u0947\u0902\u0938",
    customerBonus: "\u0917\u094D\u0930\u093E\u0939\u0915 \u092C\u094B\u0928\u0938",
    totalWithdrawable: "\u0915\u0941\u0932 \u0928\u093F\u0915\u093E\u0932\u0928\u0947 \u092F\u094B\u0917\u094D\u092F",
    withdrawBtn: "\u092A\u0948\u0938\u0947 \u0928\u093F\u0915\u093E\u0932\u0947\u0902",
    withdrawHistory: "\u0928\u093F\u0915\u093E\u0938\u0940 \u0907\u0924\u093F\u0939\u093E\u0938",
    driverWallet: "\u0921\u094D\u0930\u093E\u0907\u0935\u0930 \u0935\u0949\u0932\u0947\u091F \u0914\u0930 \u0915\u092E\u093E\u0908",
    withdrawToBank: "\u092C\u0948\u0902\u0915 \u092E\u0947\u0902 \u0928\u093F\u0915\u093E\u0932\u0947\u0902",
    liveTracking: "\u0932\u093E\u0907\u0935 \u092E\u0948\u092A \u0914\u0930 \u091F\u094D\u0930\u0948\u0915\u093F\u0902\u0917",
    orderDetails: "\u0911\u0930\u094D\u0921\u0930 \u0935\u093F\u0935\u0930\u0923",
    navHome: "\u0939\u094B\u092E",
    navMap: "\u092E\u0948\u092A",
    navChat: "\u091A\u0948\u091F",
    navOrders: "\u0911\u0930\u094D\u0921\u0930",
    navWallet: "\u0935\u0949\u0932\u0947\u091F",
    navAccount: "\u0916\u093E\u0924\u093E",
    cashInHand: "\u0939\u093E\u0925 \u092E\u0947\u0902 \u0915\u0941\u0932 \u0928\u0915\u0926",
    depositToCompany: "\u0915\u0902\u092A\u0928\u0940 \u092E\u0947\u0902 \u091C\u092E\u093E \u0915\u0930\u0947\u0902",
    driverPortal: "\u0921\u094D\u0930\u093E\u0907\u0935\u0930 \u092A\u094B\u0930\u094D\u091F\u0932",
    acceptOrder: "\u0938\u094D\u0935\u0940\u0915\u093E\u0930 \u0915\u0930\u0947\u0902 \u2713",
    declineOrder: "\u0905\u0938\u094D\u0935\u0940\u0915\u093E\u0930 \u2715",
    markDelivered: "\u0921\u093F\u0932\u0940\u0935\u0930 \u0939\u0941\u0906 \u2713",
    chatGallery: "\u0917\u0948\u0932\u0930\u0940",
    chatCamera: "\u0915\u0948\u092E\u0930\u093E",
    chatLiveGps: "\u0932\u093E\u0907\u0935 GPS",
    chatQuickMsgs: "\u0924\u094D\u0935\u0930\u093F\u0924 \u0938\u0902\u0926\u0947\u0936",
    openLiveMapTracking: "\u0932\u093E\u0907\u0935 \u0930\u0942\u091F \u092E\u0948\u092A \u0916\u094B\u0932\u0947\u0902",
    pendingAdminApproval: "\u090F\u0921\u092E\u093F\u0928 \u0915\u0940 \u092E\u0902\u091C\u093C\u0942\u0930\u0940 \u092C\u093E\u0915\u0940 \u0939\u0948"
  },
  bn: {
    ...EN_STRINGS,
    iAmCustomer: "\u0986\u09AE\u09BF \u0997\u09CD\u09B0\u09BE\u09B9\u0995",
    iAmDriver: "\u0986\u09AE\u09BF \u09A1\u09CD\u09B0\u09BE\u0987\u09AD\u09BE\u09B0",
    loginExisting: "\u09B2\u0997\u0987\u09A8 \u0995\u09B0\u09C1\u09A8",
    createAccount: "\u09A8\u09A4\u09C1\u09A8 \u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F",
    appLanguage: "\u0985\u09CD\u09AF\u09BE\u09AA\u09C7\u09B0 \u09AD\u09BE\u09B7\u09BE",
    enterMobile: "\u09AE\u09CB\u09AC\u09BE\u0987\u09B2 \u09A8\u09AE\u09CD\u09AC\u09B0 \u09B2\u09BF\u0996\u09C1\u09A8",
    bookRouteTitle: "\u0995\u09CB\u09A5\u09BE\u09AF\u09BC \u09AE\u09BE\u09B2\u09BE\u09AE\u09BE\u09B2 \u09AA\u09BE\u09A0\u09BE\u09AC\u09C7\u09A8?",
    pickupLabel: "\u09AA\u09BF\u0995\u0986\u09AA \u09A0\u09BF\u0995\u09BE\u09A8\u09BE",
    dropoffLabel: "\u09A1\u09CD\u09B0\u09AA \u09A0\u09BF\u0995\u09BE\u09A8\u09BE",
    distance: "\u09A6\u09C2\u09B0\u09A4\u09CD\u09AC",
    estimatedTime: "\u0986\u09A8\u09C1\u09AE\u09BE\u09A8\u09BF\u0995 \u09B8\u09AE\u09AF\u09BC",
    chooseVehicle: "\u0997\u09BE\u09A1\u09BC\u09BF \u09A8\u09BF\u09B0\u09CD\u09AC\u09BE\u099A\u09A8 \u0995\u09B0\u09C1\u09A8",
    bookingPayment: "\u09AC\u09C1\u0995\u09BF\u0982 \u0993 \u09AA\u09C7\u09AE\u09C7\u09A8\u09CD\u099F",
    paymentMethod: "\u09AA\u09C7\u09AE\u09C7\u09A8\u09CD\u099F \u09AE\u09BE\u09A7\u09CD\u09AF\u09AE",
    cashPayment: "\u09A8\u0997\u09A6 \u09AA\u09C7\u09AE\u09C7\u09A8\u09CD\u099F \u2014 \u09A1\u09C7\u09B2\u09BF\u09AD\u09BE\u09B0\u09BF\u09A4\u09C7 \u09A1\u09CD\u09B0\u09BE\u0987\u09AD\u09BE\u09B0\u0995\u09C7 \u09A6\u09BF\u09A8",
    bookNow: "\u098F\u0996\u09A8\u0987 \u09AC\u09C1\u0995 \u0995\u09B0\u09C1\u09A8",
    whatYouCanSend: "\u09AF\u09BE \u09AA\u09BE\u09A0\u09BE\u09A4\u09C7 \u09AA\u09BE\u09B0\u09AC\u09C7\u09A8",
    myOrders: "\u0986\u09AE\u09BE\u09B0 \u0985\u09B0\u09CD\u09A1\u09BE\u09B0",
    myProfile: "\u0986\u09AE\u09BE\u09B0 \u09AA\u09CD\u09B0\u09CB\u09AB\u09BE\u0987\u09B2",
    myWalletBonus: "\u0986\u09AE\u09BE\u09B0 \u0993\u09AF\u09BC\u09BE\u09B2\u09C7\u099F \u0993 \u09AC\u09CB\u09A8\u09BE\u09B8",
    withdrawBtn: "\u099F\u09BE\u0995\u09BE \u09A4\u09C1\u09B2\u09C1\u09A8",
    driverWallet: "\u09A1\u09CD\u09B0\u09BE\u0987\u09AD\u09BE\u09B0 \u0993\u09AF\u09BC\u09BE\u09B2\u09C7\u099F \u0993 \u0986\u09AF\u09BC",
    liveTracking: "\u09B2\u09BE\u0987\u09AD \u09AE\u09CD\u09AF\u09BE\u09AA \u099F\u09CD\u09B0\u09CD\u09AF\u09BE\u0995\u09BF\u0982",
    orderDetails: "\u0985\u09B0\u09CD\u09A1\u09BE\u09B0 \u09AC\u09BF\u09AC\u09B0\u09A3",
    navHome: "\u09B9\u09CB\u09AE",
    navMap: "\u09AE\u09CD\u09AF\u09BE\u09AA",
    navChat: "\u099A\u09CD\u09AF\u09BE\u099F",
    navOrders: "\u0985\u09B0\u09CD\u09A1\u09BE\u09B0",
    navWallet: "\u0993\u09AF\u09BC\u09BE\u09B2\u09C7\u099F",
    navAccount: "\u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F",
    cashInHand: "\u09B9\u09BE\u09A4\u09C7 \u09AE\u09CB\u099F \u09A8\u0997\u09A6",
    depositToCompany: "\u0995\u09CB\u09AE\u09CD\u09AA\u09BE\u09A8\u09BF\u09A4\u09C7 \u099C\u09AE\u09BE \u09A6\u09BF\u09A8",
    chatGallery: "\u0997\u09CD\u09AF\u09BE\u09B2\u09BE\u09B0\u09BF",
    chatCamera: "\u0995\u09CD\u09AF\u09BE\u09AE\u09C7\u09B0\u09BE",
    chatLiveGps: "\u09B2\u09BE\u0987\u09AD GPS",
    chatQuickMsgs: "\u09A6\u09CD\u09B0\u09C1\u09A4 \u09AC\u09BE\u09B0\u09CD\u09A4\u09BE",
    pendingAdminApproval: "\u0985\u09CD\u09AF\u09BE\u09A1\u09AE\u09BF\u09A8 \u0985\u09A8\u09C1\u09AE\u09CB\u09A6\u09A8\u09C7\u09B0 \u0985\u09AA\u09C7\u0995\u09CD\u09B7\u09BE\u09AF\u09BC"
  },
  tl: {
    ...EN_STRINGS,
    iAmCustomer: "AKO AY CUSTOMER",
    iAmDriver: "AKO AY DRIVER",
    loginExisting: "Mag-login",
    createAccount: "Gumawa ng Account",
    appLanguage: "Wika ng App",
    enterMobile: "Ilagay ang Mobile Number",
    bookRouteTitle: "Saan Magpapadala ng Kargamento?",
    pickupLabel: "Lokasyon ng Pickup",
    dropoffLabel: "Lokasyon ng Paghahatid",
    distance: "Distansya",
    estimatedTime: "Tinatayang Oras",
    chooseVehicle: "Pumili ng Sasakyan",
    bookingPayment: "Booking at Bayad",
    paymentMethod: "Paraan ng Bayad",
    cashPayment: "Cash Payment \u2014 Magbayad ng Cash sa Driver",
    bookNow: "I-book Ngayon",
    myOrders: "Mga Order Ko",
    myProfile: "Aking Profile",
    myWalletBonus: "Wallet at Bonus Ko",
    withdrawBtn: "MAG-WITHDRAW",
    driverWallet: "Wallet at Kita ng Driver",
    liveTracking: "Live na Mapa",
    orderDetails: "Detalye ng Order",
    navHome: "Home",
    navMap: "Mapa",
    navChat: "Chat",
    navOrders: "Orders",
    navWallet: "Wallet",
    navAccount: "Account",
    cashInHand: "Kabuuang Cash sa Kamay",
    depositToCompany: "Ideposito sa Kumpanya",
    chatGallery: "Gallery",
    chatCamera: "Kamera",
    chatLiveGps: "Live GPS",
    chatQuickMsgs: "Mabilisang Mensahe"
  },
  ml: {
    ...EN_STRINGS,
    iAmCustomer: "\u0D1E\u0D3E\u0D7B \u0D09\u0D2A\u0D2D\u0D4B\u0D15\u0D4D\u0D24\u0D3E\u0D35\u0D4D",
    iAmDriver: "\u0D1E\u0D3E\u0D7B \u0D21\u0D4D\u0D30\u0D48\u0D35\u0D7C",
    loginExisting: "\u0D32\u0D4B\u0D17\u0D3F\u0D7B",
    createAccount: "\u0D05\u0D15\u0D4D\u0D15\u0D57\u0D23\u0D4D\u0D1F\u0D4D \u0D09\u0D23\u0D4D\u0D1F\u0D3E\u0D15\u0D4D\u0D15\u0D41\u0D15",
    appLanguage: "\u0D06\u0D2A\u0D4D\u0D2A\u0D4D \u0D2D\u0D3E\u0D37",
    bookRouteTitle: "\u0D38\u0D3E\u0D27\u0D28\u0D19\u0D4D\u0D19\u0D7E \u0D0E\u0D35\u0D3F\u0D1F\u0D47\u0D15\u0D4D\u0D15\u0D4D \u0D05\u0D2F\u0D15\u0D4D\u0D15\u0D23\u0D02?",
    pickupLabel: "\u0D2A\u0D3F\u0D15\u0D4D\u0D15\u0D2A\u0D4D\u0D2A\u0D4D \u0D38\u0D4D\u0D25\u0D32\u0D02",
    dropoffLabel: "\u0D21\u0D4D\u0D30\u0D4B\u0D2A\u0D4D\u0D2A\u0D4D \u0D38\u0D4D\u0D25\u0D32\u0D02",
    distance: "\u0D26\u0D42\u0D30\u0D02",
    estimatedTime: "\u0D38\u0D2E\u0D2F\u0D02",
    chooseVehicle: "\u0D35\u0D3E\u0D39\u0D28\u0D02 \u0D24\u0D3F\u0D30\u0D1E\u0D4D\u0D1E\u0D46\u0D1F\u0D41\u0D15\u0D4D\u0D15\u0D41\u0D15",
    bookNow: "\u0D07\u0D2A\u0D4D\u0D2A\u0D4B\u0D7E \u0D2C\u0D41\u0D15\u0D4D\u0D15\u0D4D \u0D1A\u0D46\u0D2F\u0D4D\u0D2F\u0D41\u0D15",
    myOrders: "\u0D0E\u0D28\u0D4D\u0D31\u0D46 \u0D13\u0D7C\u0D21\u0D31\u0D41\u0D15\u0D7E",
    myProfile: "\u0D2A\u0D4D\u0D30\u0D4A\u0D2B\u0D48\u0D7D",
    driverWallet: "\u0D21\u0D4D\u0D30\u0D48\u0D35\u0D7C \u0D35\u0D3E\u0D32\u0D31\u0D4D\u0D31\u0D4D",
    liveTracking: "\u0D32\u0D48\u0D35\u0D4D \u0D2E\u0D3E\u0D2A\u0D4D\u0D2A\u0D4D",
    cashInHand: "\u0D15\u0D48\u0D2F\u0D3F\u0D32\u0D41\u0D33\u0D4D\u0D33 \u0D06\u0D15\u0D46 \u0D2A\u0D23\u0D02",
    depositToCompany: "\u0D15\u0D2E\u0D4D\u0D2A\u0D28\u0D3F\u0D2F\u0D3F\u0D7D \u0D28\u0D3F\u0D15\u0D4D\u0D37\u0D47\u0D2A\u0D3F\u0D15\u0D4D\u0D15\u0D41\u0D15",
    chatGallery: "\u0D17\u0D3E\u0D32\u0D31\u0D3F",
    chatCamera: "\u0D15\u0D4D\u0D2F\u0D3E\u0D2E\u0D31",
    chatLiveGps: "\u0D32\u0D48\u0D35\u0D4D GPS",
    chatQuickMsgs: "\u0D35\u0D47\u0D17 \u0D38\u0D28\u0D4D\u0D26\u0D47\u0D36\u0D19\u0D4D\u0D19\u0D7E"
  },
  ta: {
    ...EN_STRINGS,
    iAmCustomer: "\u0BA8\u0BBE\u0BA9\u0BCD \u0BB5\u0BBE\u0B9F\u0BBF\u0B95\u0BCD\u0B95\u0BC8\u0BAF\u0BBE\u0BB3\u0BB0\u0BCD",
    iAmDriver: "\u0BA8\u0BBE\u0BA9\u0BCD \u0B93\u0B9F\u0BCD\u0B9F\u0BC1\u0BA8\u0BB0\u0BCD",
    loginExisting: "\u0B89\u0BB3\u0BCD\u0BA8\u0BC1\u0BB4\u0BC8\u0B95",
    createAccount: "\u0B95\u0BA3\u0B95\u0BCD\u0B95\u0BC1 \u0B89\u0BB0\u0BC1\u0BB5\u0BBE\u0B95\u0BCD\u0B95\u0BC1\u0B95",
    appLanguage: "\u0B9A\u0BC6\u0BAF\u0BB2\u0BBF \u0BAE\u0BCA\u0BB4\u0BBF",
    bookRouteTitle: "\u0B9A\u0BB0\u0B95\u0BCD\u0B95\u0BC1 \u0B8E\u0B99\u0BCD\u0B95\u0BC7 \u0B85\u0BA9\u0BC1\u0BAA\u0BCD\u0BAA \u0BB5\u0BC7\u0BA3\u0BCD\u0B9F\u0BC1\u0BAE\u0BCD?",
    pickupLabel: "\u0B8E\u0B9F\u0BC1\u0B95\u0BCD\u0B95\u0BC1\u0BAE\u0BCD \u0B87\u0B9F\u0BAE\u0BCD",
    dropoffLabel: "\u0B87\u0BB1\u0B95\u0BCD\u0B95\u0BC1\u0BAE\u0BCD \u0B87\u0B9F\u0BAE\u0BCD",
    distance: "\u0BA4\u0BC2\u0BB0\u0BAE\u0BCD",
    estimatedTime: "\u0BA8\u0BC7\u0BB0\u0BAE\u0BCD",
    chooseVehicle: "\u0BB5\u0BBE\u0B95\u0BA9\u0BA4\u0BCD\u0BA4\u0BC8\u0BA4\u0BCD \u0BA4\u0BC7\u0BB0\u0BCD\u0BB5\u0BC1 \u0B9A\u0BC6\u0BAF\u0BCD\u0B95",
    bookNow: "\u0B87\u0BAA\u0BCD\u0BAA\u0BCB\u0BA4\u0BC1 \u0BAE\u0BC1\u0BA9\u0BCD\u0BAA\u0BA4\u0BBF\u0BB5\u0BC1 \u0B9A\u0BC6\u0BAF\u0BCD\u0B95",
    myOrders: "\u0B8E\u0BA9\u0BCD \u0B86\u0BB0\u0BCD\u0B9F\u0BB0\u0BCD\u0B95\u0BB3\u0BCD",
    myProfile: "\u0B8E\u0BA9\u0BCD \u0B9A\u0BC1\u0BAF\u0BB5\u0BBF\u0BB5\u0BB0\u0BAE\u0BCD",
    driverWallet: "\u0B93\u0B9F\u0BCD\u0B9F\u0BC1\u0BA8\u0BB0\u0BCD \u0BB5\u0BBE\u0BB2\u0B9F\u0BCD",
    liveTracking: "\u0BA8\u0BC7\u0BB0\u0B9F\u0BBF \u0BB5\u0BB0\u0BC8\u0BAA\u0B9F\u0BAE\u0BCD",
    cashInHand: "\u0B95\u0BC8\u0BAF\u0BBF\u0BB2\u0BCD \u0B89\u0BB3\u0BCD\u0BB3 \u0BAE\u0BCA\u0BA4\u0BCD\u0BA4 \u0BAA\u0BA3\u0BAE\u0BCD",
    depositToCompany: "\u0BA8\u0BBF\u0BB1\u0BC1\u0BB5\u0BA9\u0BA4\u0BCD\u0BA4\u0BBF\u0BB2\u0BCD \u0B9F\u0BC6\u0BAA\u0BBE\u0B9A\u0BBF\u0B9F\u0BCD \u0B9A\u0BC6\u0BAF\u0BCD\u0B95",
    chatGallery: "\u0B95\u0BC7\u0BB2\u0BB0\u0BBF",
    chatCamera: "\u0B95\u0BC7\u0BAE\u0BB0\u0BBE",
    chatLiveGps: "\u0BA8\u0BC7\u0BB0\u0B9F\u0BBF GPS",
    chatQuickMsgs: "\u0BB5\u0BBF\u0BB0\u0BC8\u0BB5\u0BC1 \u0B9A\u0BC6\u0BAF\u0BCD\u0BA4\u0BBF\u0B95\u0BB3\u0BCD"
  },
  fa: {
    ...EN_STRINGS,
    iAmCustomer: "\u0645\u0646 \u0645\u0634\u062A\u0631\u06CC \u0647\u0633\u062A\u0645",
    iAmDriver: "\u0645\u0646 \u0631\u0627\u0646\u0646\u062F\u0647 \u0647\u0633\u062A\u0645",
    loginExisting: "\u0648\u0631\u0648\u062F \u0628\u0647 \u062D\u0633\u0627\u0628",
    createAccount: "\u0627\u06CC\u062C\u0627\u062F \u062D\u0633\u0627\u0628 \u06A9\u0627\u0631\u0628\u0631\u06CC",
    selectCountry: "\u06A9\u0634\u0648\u0631 \u0648 \u0627\u0631\u0632 (+\u06F1\u06F9\u06F5 \u06A9\u0634\u0648\u0631)",
    appLanguage: "\u0632\u0628\u0627\u0646 \u0628\u0631\u0646\u0627\u0645\u0647",
    enterMobile: "\u0634\u0645\u0627\u0631\u0647 \u0645\u0648\u0628\u0627\u06CC\u0644 \u0631\u0627 \u0648\u0627\u0631\u062F \u06A9\u0646\u06CC\u062F",
    verifyOtpLogin: "\u062A\u0627\u06CC\u06CC\u062F \u06A9\u062F \u0648 \u0648\u0631\u0648\u062F",
    bookRouteTitle: "\u0628\u0627\u0631 \u0631\u0627 \u0628\u0647 \u06A9\u062C\u0627 \u0627\u0631\u0633\u0627\u0644 \u0645\u06CC\u200C\u06A9\u0646\u06CC\u062F\u061F",
    checkPriceFirst: "\u0645\u062D\u0627\u0633\u0628\u0647 \u0632\u0646\u062F\u0647 \u0642\u06CC\u0645\u062A",
    pickupLabel: "\u0645\u0628\u062F\u0627 \u0628\u0627\u0631\u06AF\u06CC\u0631\u06CC",
    dropoffLabel: "\u0645\u0642\u0635\u062F \u062A\u062D\u0648\u06CC\u0644",
    distance: "\u0645\u0633\u0627\u0641\u062A",
    estimatedTime: "\u0632\u0645\u0627\u0646 \u062A\u062E\u0645\u06CC\u0646\u06CC",
    chooseVehicle: "\u0627\u0646\u062A\u062E\u0627\u0628 \u062E\u0648\u062F\u0631\u0648",
    bookingPayment: "\u0631\u0632\u0631\u0648 \u0648 \u067E\u0631\u062F\u0627\u062E\u062A",
    paymentMethod: "\u0631\u0648\u0634 \u067E\u0631\u062F\u0627\u062E\u062A",
    cashPayment: "\u067E\u0631\u062F\u0627\u062E\u062A \u0646\u0642\u062F\u06CC \u2014 \u067E\u0631\u062F\u0627\u062E\u062A \u0628\u0647 \u0631\u0627\u0646\u0646\u062F\u0647 \u0647\u0646\u06AF\u0627\u0645 \u062A\u062D\u0648\u06CC\u0644",
    bookNow: "\u062B\u0628\u062A \u0633\u0641\u0627\u0631\u0634 \u0641\u0648\u0631\u06CC",
    myOrders: "\u0633\u0641\u0627\u0631\u0634\u200C\u0647\u0627\u06CC \u0645\u0646",
    myProfile: "\u067E\u0631\u0648\u0641\u0627\u06CC\u0644 \u0645\u0646",
    myWalletBonus: "\u06A9\u06CC\u0641 \u067E\u0648\u0644 \u0648 \u067E\u0627\u062F\u0627\u0634 \u0645\u0646",
    withdrawBtn: "\u0628\u0631\u062F\u0627\u0634\u062A \u0648\u062C\u0647",
    driverWallet: "\u06A9\u06CC\u0641 \u067E\u0648\u0644 \u0648 \u062F\u0631\u0622\u0645\u062F \u0631\u0627\u0646\u0646\u062F\u0647",
    liveTracking: "\u0646\u0642\u0634\u0647 \u0648 \u0631\u062F\u06CC\u0627\u0628\u06CC \u0632\u0646\u062F\u0647",
    orderDetails: "\u062C\u0632\u0626\u06CC\u0627\u062A \u0633\u0641\u0627\u0631\u0634",
    navHome: "\u062E\u0627\u0646\u0647",
    navMap: "\u0646\u0642\u0634\u0647",
    navChat: "\u0686\u062A",
    navOrders: "\u0633\u0641\u0627\u0631\u0634\u200C\u0647\u0627",
    navWallet: "\u06A9\u06CC\u0641 \u067E\u0648\u0644",
    navAccount: "\u062D\u0633\u0627\u0628",
    cashInHand: "\u06A9\u0644 \u0648\u062C\u0647 \u0646\u0642\u062F \u062F\u0631 \u062F\u0633\u062A",
    depositToCompany: "\u0648\u0627\u0631\u06CC\u0632 \u0628\u0647 \u0634\u0631\u06A9\u062A",
    chatGallery: "\u06AF\u0627\u0644\u0631\u06CC",
    chatCamera: "\u062F\u0648\u0631\u0628\u06CC\u0646",
    chatLiveGps: "\u0645\u0648\u0642\u0639\u06CC\u062A \u0632\u0646\u062F\u0647",
    chatQuickMsgs: "\u067E\u06CC\u0627\u0645 \u0633\u0631\u06CC\u0639"
  },
  tr: {
    ...EN_STRINGS,
    iAmCustomer: "M\xDC\u015ETER\u0130Y\u0130M",
    iAmDriver: "S\xDCR\xDCC\xDCY\xDCM",
    loginExisting: "Giri\u015F Yap",
    createAccount: "Hesap Olu\u015Ftur",
    appLanguage: "Uygulama Dili",
    enterMobile: "Telefon Numaras\u0131 Girin",
    bookRouteTitle: "Kargoyu Nereye G\xF6nderiyorsunuz?",
    pickupLabel: "Al\u0131\u015F Noktas\u0131",
    dropoffLabel: "Teslimat Noktas\u0131",
    distance: "Mesafe",
    estimatedTime: "Tahmini S\xFCre",
    chooseVehicle: "Ara\xE7 Se\xE7in",
    bookingPayment: "Rezervasyon ve \xD6deme",
    paymentMethod: "\xD6deme Y\xF6ntemi",
    cashPayment: "Nakit \xD6deme \u2014 Teslimatta S\xFCr\xFCc\xFCye \xD6de",
    bookNow: "Hemen Rezervasyon Yap",
    myOrders: "Sipari\u015Flerim",
    myProfile: "Profilim",
    myWalletBonus: "C\xFCzdan\u0131m ve Bonus",
    withdrawBtn: "PARA \xC7EK",
    driverWallet: "S\xFCr\xFCc\xFC C\xFCzdan\u0131 ve Kazan\xE7",
    liveTracking: "Canl\u0131 Harita Takibi",
    orderDetails: "Sipari\u015F Detay\u0131",
    navHome: "Ana Sayfa",
    navMap: "Harita",
    navChat: "Sohbet",
    navOrders: "Sipari\u015Fler",
    navWallet: "C\xFCzdan",
    navAccount: "Hesap",
    cashInHand: "Eldeki Toplam Nakit",
    depositToCompany: "\u015Eirkete Yat\u0131r",
    chatGallery: "Galeri",
    chatCamera: "Kamera",
    chatLiveGps: "Canl\u0131 GPS",
    chatQuickMsgs: "H\u0131zl\u0131 Mesajlar"
  },
  fr: {
    ...EN_STRINGS,
    iAmCustomer: "JE SUIS CLIENT",
    iAmDriver: "JE SUIS CHAUFFEUR",
    loginExisting: "Connexion",
    createAccount: "Cr\xE9er un compte",
    appLanguage: "Langue de l\u2019application",
    enterMobile: "Num\xE9ro de mobile",
    bookRouteTitle: "O\xF9 envoyez-vous votre colis ?",
    pickupLabel: "Lieu de prise en charge",
    dropoffLabel: "Lieu de livraison",
    distance: "Distance",
    estimatedTime: "Temps estim\xE9",
    chooseVehicle: "Choisir le v\xE9hicule",
    bookingPayment: "R\xE9servation & Paiement",
    paymentMethod: "Mode de paiement",
    cashPayment: "Paiement en esp\xE8ces \xE0 la livraison",
    bookNow: "R\xE9server maintenant",
    myOrders: "Mes commandes",
    myProfile: "Mon profil",
    myWalletBonus: "Portefeuille & Bonus",
    withdrawBtn: "RETIRER",
    driverWallet: "Portefeuille Chauffeur",
    liveTracking: "Carte & Suivi en direct",
    orderDetails: "D\xE9tails commande",
    navHome: "Accueil",
    navMap: "Carte",
    navChat: "Chat",
    navOrders: "Commandes",
    navWallet: "Portefeuille",
    navAccount: "Compte",
    cashInHand: "Esp\xE8ces en main",
    depositToCompany: "D\xE9poser \xE0 la soci\xE9t\xE9",
    chatGallery: "Galerie",
    chatCamera: "Cam\xE9ra",
    chatLiveGps: "GPS Direct",
    chatQuickMsgs: "Messages rapides"
  },
  es: {
    ...EN_STRINGS,
    iAmCustomer: "SOY CLIENTE",
    iAmDriver: "SOY CONDUCTOR",
    loginExisting: "Iniciar Sesi\xF3n",
    createAccount: "Crear Cuenta",
    appLanguage: "Idioma de la App",
    enterMobile: "N\xFAmero de m\xF3vil",
    bookRouteTitle: "\xBFA d\xF3nde env\xEDas la carga?",
    pickupLabel: "Punto de recogida",
    dropoffLabel: "Punto de entrega",
    distance: "Distancia",
    estimatedTime: "Tiempo estimado",
    chooseVehicle: "Elegir veh\xEDculo",
    bookingPayment: "Reserva y Pago",
    paymentMethod: "M\xE9todo de pago",
    cashPayment: "Pago en efectivo al conductor",
    bookNow: "Reservar ahora",
    myOrders: "Mis pedidos",
    myProfile: "Mi perfil",
    myWalletBonus: "Billetera y Bono",
    withdrawBtn: "RETIRAR",
    driverWallet: "Billetera del Conductor",
    liveTracking: "Mapa y Rastreo en Vivo",
    orderDetails: "Detalles del pedido",
    navHome: "Inicio",
    navMap: "Mapa",
    navChat: "Chat",
    navOrders: "Pedidos",
    navWallet: "Billetera",
    navAccount: "Cuenta",
    cashInHand: "Efectivo en mano",
    depositToCompany: "Depositar a la empresa",
    chatGallery: "Galer\xEDa",
    chatCamera: "C\xE1mara",
    chatLiveGps: "GPS en vivo",
    chatQuickMsgs: "Mensajes r\xE1pidos"
  },
  ru: {
    ...EN_STRINGS,
    iAmCustomer: "\u042F \u041A\u041B\u0418\u0415\u041D\u0422",
    iAmDriver: "\u042F \u0412\u041E\u0414\u0418\u0422\u0415\u041B\u042C",
    loginExisting: "\u0412\u043E\u0439\u0442\u0438",
    createAccount: "\u0421\u043E\u0437\u0434\u0430\u0442\u044C \u0430\u043A\u043A\u0430\u0443\u043D\u0442",
    appLanguage: "\u042F\u0437\u044B\u043A \u043F\u0440\u0438\u043B\u043E\u0436\u0435\u043D\u0438\u044F",
    enterMobile: "\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u043D\u043E\u043C\u0435\u0440 \u0442\u0435\u043B\u0435\u0444\u043E\u043D\u0430",
    bookRouteTitle: "\u041A\u0443\u0434\u0430 \u043E\u0442\u043F\u0440\u0430\u0432\u0438\u0442\u044C \u0433\u0440\u0443\u0437?",
    pickupLabel: "\u0410\u0434\u0440\u0435\u0441 \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u0438\u044F",
    dropoffLabel: "\u0410\u0434\u0440\u0435\u0441 \u0434\u043E\u0441\u0442\u0430\u0432\u043A\u0438",
    distance: "\u0420\u0430\u0441\u0441\u0442\u043E\u044F\u043D\u0438\u0435",
    estimatedTime: "\u0412\u0440\u0435\u043C\u044F \u0432 \u043F\u0443\u0442\u0438",
    chooseVehicle: "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0442\u0440\u0430\u043D\u0441\u043F\u043E\u0440\u0442",
    bookingPayment: "\u0411\u0440\u043E\u043D\u0438\u0440\u043E\u0432\u0430\u043D\u0438\u0435 \u0438 \u043E\u043F\u043B\u0430\u0442\u0430",
    paymentMethod: "\u0421\u043F\u043E\u0441\u043E\u0431 \u043E\u043F\u043B\u0430\u0442\u044B",
    cashPayment: "\u041D\u0430\u043B\u0438\u0447\u043D\u044B\u0435 \u2014 \u043E\u043F\u043B\u0430\u0442\u0430 \u0432\u043E\u0434\u0438\u0442\u0435\u043B\u044E \u043F\u0440\u0438 \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u0438",
    bookNow: "\u0417\u0430\u043A\u0430\u0437\u0430\u0442\u044C \u0441\u0435\u0439\u0447\u0430\u0441",
    myOrders: "\u041C\u043E\u0438 \u0437\u0430\u043A\u0430\u0437\u044B",
    myProfile: "\u041C\u043E\u0439 \u043F\u0440\u043E\u0444\u0438\u043B\u044C",
    myWalletBonus: "\u041A\u043E\u0448\u0435\u043B\u0435\u043A \u0438 \u0431\u043E\u043D\u0443\u0441\u044B",
    withdrawBtn: "\u0412\u042B\u0412\u0415\u0421\u0422\u0418",
    driverWallet: "\u041A\u043E\u0448\u0435\u043B\u0435\u043A \u0432\u043E\u0434\u0438\u0442\u0435\u043B\u044F",
    liveTracking: "\u041E\u043D\u043B\u0430\u0439\u043D-\u043A\u0430\u0440\u0442\u0430 \u0438 \u0442\u0440\u0435\u043A\u0438\u043D\u0433",
    orderDetails: "\u0414\u0435\u0442\u0430\u043B\u0438 \u0437\u0430\u043A\u0430\u0437\u0430",
    navHome: "\u0413\u043B\u0430\u0432\u043D\u0430\u044F",
    navMap: "\u041A\u0430\u0440\u0442\u0430",
    navChat: "\u0427\u0430\u0442",
    navOrders: "\u0417\u0430\u043A\u0430\u0437\u044B",
    navWallet: "\u041A\u043E\u0448\u0435\u043B\u0435\u043A",
    navAccount: "\u041F\u0440\u043E\u0444\u0438\u043B\u044C",
    cashInHand: "\u041D\u0430\u043B\u0438\u0447\u043D\u044B\u0435 \u043D\u0430 \u0440\u0443\u043A\u0430\u0445",
    depositToCompany: "\u0421\u0434\u0430\u0442\u044C \u0432 \u043A\u043E\u043C\u043F\u0430\u043D\u0438\u044E",
    chatGallery: "\u0413\u0430\u043B\u0435\u0440\u0435\u044F",
    chatCamera: "\u041A\u0430\u043C\u0435\u0440\u0430",
    chatLiveGps: "Live GPS",
    chatQuickMsgs: "\u0411\u044B\u0441\u0442\u0440\u044B\u0435 \u0444\u0440\u0430\u0437\u044B"
  },
  zh: {
    ...EN_STRINGS,
    iAmCustomer: "\u6211\u662F\u5BA2\u6237",
    iAmDriver: "\u6211\u662F\u53F8\u673A",
    loginExisting: "\u767B\u5F55\u8D26\u53F7",
    createAccount: "\u521B\u5EFA\u65B0\u8D26\u53F7",
    appLanguage: "\u5E94\u7528\u8BED\u8A00",
    enterMobile: "\u8F93\u5165\u624B\u673A\u53F7\u7801",
    bookRouteTitle: "\u8D27\u7269\u8FD0\u9001\u5230\u54EA\u91CC\uFF1F",
    pickupLabel: "\u53D6\u8D27\u5730\u70B9",
    dropoffLabel: "\u9001\u8FBE\u5730\u70B9",
    distance: "\u8DDD\u79BB",
    estimatedTime: "\u9884\u8BA1\u65F6\u95F4",
    chooseVehicle: "\u9009\u62E9\u8F66\u578B",
    bookingPayment: "\u9884\u8BA2\u4E0E\u652F\u4ED8",
    paymentMethod: "\u652F\u4ED8\u65B9\u5F0F",
    cashPayment: "\u73B0\u91D1\u652F\u4ED8 \u2014 \u8D27\u5230\u4ED8\u6B3E\u7ED9\u53F8\u673A",
    bookNow: "\u7ACB\u5373\u9884\u8BA2",
    myOrders: "\u6211\u7684\u8BA2\u5355",
    myProfile: "\u4E2A\u4EBA\u8D44\u6599",
    myWalletBonus: "\u6211\u7684\u94B1\u5305\u4E0E\u5956\u52B1",
    withdrawBtn: "\u63D0\u73B0",
    driverWallet: "\u53F8\u673A\u94B1\u5305\u4E0E\u6536\u5165",
    liveTracking: "\u5B9E\u65F6\u5730\u56FE\u8FFD\u8E2A",
    orderDetails: "\u8BA2\u5355\u8BE6\u60C5",
    navHome: "\u9996\u9875",
    navMap: "\u5730\u56FE",
    navChat: "\u804A\u5929",
    navOrders: "\u8BA2\u5355",
    navWallet: "\u94B1\u5305",
    navAccount: "\u8D26\u6237",
    cashInHand: "\u624B\u6301\u73B0\u91D1\u603B\u989D",
    depositToCompany: "\u4E0A\u7F34\u516C\u53F8",
    chatGallery: "\u76F8\u518C",
    chatCamera: "\u76F8\u673A",
    chatLiveGps: "\u5B9E\u65F6\u5B9A\u4F4D",
    chatQuickMsgs: "\u5FEB\u6377\u6D88\u606F"
  }
};
function detectCountryFromPhone(phone, fallbackCountryCode) {
  const raw = (phone || "").trim();
  const digits = raw.replace(/\D/g, "");
  if (digits) {
    const normalized = digits.startsWith("00") ? digits.slice(2) : digits;
    const sorted = [...ALL_COUNTRIES].sort(
      (a, b) => b.dialCode.replace(/\D/g, "").length - a.dialCode.replace(/\D/g, "").length
    );
    for (const c of sorted) {
      const dialDigits = c.dialCode.replace(/\D/g, "");
      if (dialDigits && normalized.startsWith(dialDigits)) {
        return c;
      }
    }
    if (/^05\d{7,8}$/.test(digits)) {
      return getCountryByCode("ae");
    }
  }
  return getCountryByCode(fallbackCountryCode || "ae");
}

// src/data/smartDriveData.ts
var IMAGES = {
  logo: "/assets/aistudio/WhatsApp_Image_2026-11-17_at_4.56.51_PM_3638a8c1.jpeg",
  headerBanner: "/assets/aistudio/Car_fb9ee617.jpg",
  headerVideoDay: "/assets/dubai_fleet_day.mp4",
  headerVideoNight: "/assets/dubai_fleet_night.mp4",
  adPromoVideo: "/assets/smartdrive_ad_promo.mp4",
  adExpressVideo: "/assets/smartdrive_express_video.mp4",
  bike: "/assets/aistudio/Bike_eca3edff.jpg",
  car: "/assets/aistudio/Car_fb9ee617.jpg",
  pickup1Ton: "/assets/aistudio/Pickup-1_Ton_515fa8d2.jpg",
  pickup3Ton: "/assets/aistudio/Pickup_3Ton_2a4a78fb.jpg",
  recovery: "/assets/aistudio/d2fe4ffc-3066-4a23-9239-15c60d77c748_e9ebe8d2.jpeg",
  pickup15Ton: "/assets/aistudio/6919e00e-55b9-4101-a341-baae22f2d1ea_25f4b6fe.jpeg",
  customerAvatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=300&auto=format&fit=crop&q=80",
  driverAvatar: "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=300&auto=format&fit=crop&q=80"
};
var DEFAULT_HEADER_MEDIA = {
  mode: "video",
  videoUrl: IMAGES.headerVideoDay,
  posterUrl: IMAGES.headerBanner,
  autoplay: true,
  loop: true,
  muted: true,
  playbackRate: 1,
  overlayOpacity: 55,
  overlayTint: "#FFFFFF",
  blurPx: 0,
  showOnCustomer: true,
  showOnDriver: true,
  showOnLogin: true,
  showOnAdmin: true
};
var HEADER_VIDEO_PRESETS = [
  {
    id: "dubai-day",
    label: "Dubai Highway Fleet (Day)",
    subtitle: "Cars, Pickups, 3-Ton Truck, Bike & Recovery on Sheikh Zayed Rd",
    url: IMAGES.headerVideoDay,
    poster: IMAGES.headerBanner
  },
  {
    id: "dubai-night",
    label: "Dubai Skyline Highway (Twilight)",
    subtitle: "Illuminated Burj Khalifa & UAE highway convoy at dusk",
    url: IMAGES.headerVideoNight,
    poster: IMAGES.headerBanner
  }
];
var DEFAULT_ADS = [
  {
    id: "ad-1",
    type: "video",
    duration: 12e3,
    tag: "Smart Drive Live Video",
    tagColor: "text-orange",
    title: "Fast Bike, Car & Cargo Fleet 24/7",
    text: "Verified drivers ready in minutes \u2014 Bike, Car, Pickup 1T, 3T & Recovery.",
    mediaUrl: IMAGES.adPromoVideo,
    btnText: "Book Now",
    country: "all",
    active: true
  },
  {
    id: "ad-2",
    type: "video",
    duration: 1e4,
    tag: "Smart Choice Express Video",
    tagColor: "text-emerald-400",
    title: "Same Day Urgent Parcel & Cargo Dispatch",
    text: "Watch: 10-second booking to doorstep handover in action.",
    mediaUrl: IMAGES.adExpressVideo,
    btnText: "Watch & Book",
    country: "all",
    active: true
  },
  {
    id: "ad-3",
    type: "photo",
    duration: 5e3,
    tag: "Warehouse & Shop Cargo",
    tagColor: "text-amber-400",
    title: "Heavy 3-Ton Fleet Ready 24/7",
    text: "Bulk cargo, pallets & industrial machines shifted safely.",
    mediaUrl: IMAGES.pickup3Ton,
    btnText: "Book 3-Ton",
    country: "all",
    active: true
  }
];
var DEFAULT_CUSTOM_FEATURES = [
  {
    id: "feat-food",
    name: "Food Delivery",
    photo: IMAGES.car,
    price: "30",
    audience: "both",
    active: true
  },
  {
    id: "feat-bike-ride",
    name: "Bike Passenger Ride",
    photo: IMAGES.bike,
    price: "15",
    audience: "both",
    active: true
  }
];
var DEFAULT_MASTER_CONFIG = {
  appName: "SMART DRIVE",
  logoUrl: IMAGES.logo,
  primaryColor: "#0F1E36",
  accentColor: "#FF6B00",
  vatPct: 5,
  welcomeBonusAed: 50,
  referralBonusAed: 50,
  customerReferralBonusAed: 25,
  partnerReferralBonusAed: 60,
  targetTrips: 10,
  targetBonusAed: 100,
  otpMode: "live",
  adminLiveOtpChannel: "whatsapp",
  whatsappBusinessNumber: "+971 54 267 7178",
  whatsappPhoneNumberId: "1571917712662852",
  whatsappAccessToken: "",
  whatsappTemplateName: "new_order_alert",
  firebaseApiKey: "",
  showAdsBox: true,
  ads: DEFAULT_ADS,
  showSendBox: true,
  whatYouCanSend: [
    "Same Day Delivery",
    "Commercial Goods",
    "Furniture \u2014 Sofa, Fridge",
    "Home / Office Shifting"
  ],
  showFeaturesBox: false,
  customFeatures: DEFAULT_CUSTOM_FEATURES,
  vehiclePricing: {
    bike: {
      baseFareAed: 10,
      perKmAed: 0.8,
      active: true,
      name: "Motorcycle / Bike",
      shortName: "Bike",
      eta: "5 Min",
      photo: IMAGES.bike
    },
    car: {
      baseFareAed: 18,
      perKmAed: 1.2,
      active: true,
      name: "Car / Sedan",
      shortName: "Car",
      eta: "8 Min",
      photo: IMAGES.car
    },
    pickup1ton: {
      baseFareAed: 30,
      perKmAed: 1.8,
      active: true,
      name: "Pickup 1 Ton",
      shortName: "Pickup 1 Ton",
      eta: "10 Min",
      photo: IMAGES.pickup1Ton
    },
    pickup3ton: {
      baseFareAed: 50,
      perKmAed: 2.5,
      active: true,
      name: "Pickup 3 Ton",
      shortName: "Pickup 3 Ton",
      eta: "15 Min",
      photo: IMAGES.pickup3Ton
    },
    recovery: {
      baseFareAed: 75,
      perKmAed: 3,
      active: true,
      name: "Recovery Vehicle",
      shortName: "Recovery",
      eta: "15 Min",
      photo: IMAGES.recovery
    },
    pickup15ton: {
      baseFareAed: 40,
      perKmAed: 2,
      active: true,
      name: "Pickup 1.5 Ton",
      shortName: "Pickup 1.5 Ton",
      eta: "12 Min",
      photo: IMAGES.pickup15Ton
    }
  },
  vehicleCommissions: {
    bike: 18,
    car: 18,
    pickup1ton: 18,
    pickup3ton: 18,
    recovery: 18,
    pickup15ton: 18
  },
  driverSearchRadiusKm: 20,
  autoPaymentRoutingEnabled: true,
  autoVerifyDocuments: false,
  autoApproveDocs6Hours: true,
  autoApproveHours: 6,
  headerMedia: DEFAULT_HEADER_MEDIA
};
var DEFAULT_SAVED_CARDS = [
  {
    id: "card_nbd_4820",
    bank: "Emirates NBD",
    type: "Visa Signature Debit",
    network: "VISA",
    last4: "4820",
    cardHolder: "Tariq Mansoori",
    exp: "08/28",
    isDefault: true,
    logoBg: "bg-blue-900",
    logoText: "ENBD"
  },
  {
    id: "card_adcb_9152",
    bank: "ADCB",
    type: "TouchPoints Mastercard",
    network: "MASTERCARD",
    last4: "9152",
    cardHolder: "Tariq Mansoori",
    exp: "11/27",
    isDefault: false,
    logoBg: "bg-red-800",
    logoText: "ADCB"
  },
  {
    id: "pay_apple_pay",
    bank: "Apple Pay",
    type: "Express Checkout",
    network: "APPLE_PAY",
    last4: "4820",
    cardHolder: "Tariq Mansoori (Touch ID / Face ID)",
    exp: "Active",
    isDefault: false,
    logoBg: "bg-slate-900",
    logoText: "PAY"
  },
  {
    id: "bank_iban_nbd",
    bank: "Bank Account (IBAN)",
    type: "Direct Bank Debit",
    network: "IBAN",
    last4: "4820",
    cardHolder: "IBAN: AE12 0260 0012 3456 4820",
    exp: "Verified",
    isDefault: false,
    logoBg: "bg-emerald-900",
    logoText: "IBAN"
  }
];
var DEFAULT_COMPANY_CONTACT = {
  phone: "+971 4 800 76278",
  email: "support@smartdrive.ae",
  whatsapp: "+971 50 123 4567",
  address: "Level 18, Al Saada Tower, Sheikh Zayed Road, Trade Centre 1, Dubai, UAE"
};
var DEFAULT_MASTER_ADMIN = {
  name: "Super Admin Master",
  mobile: "0588070355",
  gmail: "admin.smartdrive@gmail.com",
  pin: "1234",
  createdAt: "14 Nov 2026",
  isSetupComplete: true,
  faceRegistered: false,
  faceLockEnabled: false,
  faceLockoutUntil: 0,
  failedFaceAttempts: 0
};
var COUNTRY_DIAL_CODES = Object.fromEntries(
  ALL_COUNTRIES.map((c) => [
    c.countryCode,
    {
      flag: c.flag,
      code: c.dialCode,
      label: `${c.name} (${c.code})`,
      placeholder: c.phonePlaceholder
    }
  ])
);
var GLOBAL_195_COUNTRIES = ALL_COUNTRIES.map((c) => ({
  countryCode: c.countryCode,
  flag: c.flag,
  name: c.name,
  currencyCode: c.code,
  dialCode: c.dialCode
}));

// src/data/countriesData.ts
var RAW_195_COUNTRIES_DATA = [
  { code: "AF", name: "Afghanistan", flag: "\u{1F1E6}\u{1F1EB}", dialCode: "+93", currency: "AFN" },
  { code: "AL", name: "Albania", flag: "\u{1F1E6}\u{1F1F1}", dialCode: "+355", currency: "ALL" },
  { code: "DZ", name: "Algeria", flag: "\u{1F1E9}\u{1F1FF}", dialCode: "+213", currency: "DZD" },
  { code: "AD", name: "Andorra", flag: "\u{1F1E6}\u{1F1E9}", dialCode: "+376", currency: "EUR" },
  { code: "AO", name: "Angola", flag: "\u{1F1E6}\u{1F1F4}", dialCode: "+244", currency: "AOA" },
  { code: "AG", name: "Antigua and Barbuda", flag: "\u{1F1E6}\u{1F1EC}", dialCode: "+1-268", currency: "XCD" },
  { code: "AR", name: "Argentina", flag: "\u{1F1E6}\u{1F1F7}", dialCode: "+54", currency: "ARS" },
  { code: "AM", name: "Armenia", flag: "\u{1F1E6}\u{1F1F2}", dialCode: "+374", currency: "AMD" },
  { code: "AU", name: "Australia", flag: "\u{1F1E6}\u{1F1FA}", dialCode: "+61", currency: "AUD" },
  { code: "AT", name: "Austria", flag: "\u{1F1E6}\u{1F1F9}", dialCode: "+43", currency: "EUR" },
  { code: "AZ", name: "Azerbaijan", flag: "\u{1F1E6}\u{1F1FF}", dialCode: "+994", currency: "AZN" },
  { code: "BS", name: "Bahamas", flag: "\u{1F1E7}\u{1F1F8}", dialCode: "+1-242", currency: "BSD" },
  { code: "BH", name: "Bahrain", flag: "\u{1F1E7}\u{1F1ED}", dialCode: "+973", currency: "BHD" },
  { code: "BD", name: "Bangladesh", flag: "\u{1F1E7}\u{1F1E9}", dialCode: "+880", currency: "BDT" },
  { code: "BB", name: "Barbados", flag: "\u{1F1E7}\u{1F1E7}", dialCode: "+1-246", currency: "BBD" },
  { code: "BY", name: "Belarus", flag: "\u{1F1E7}\u{1F1FE}", dialCode: "+375", currency: "BYN" },
  { code: "BE", name: "Belgium", flag: "\u{1F1E7}\u{1F1EA}", dialCode: "+32", currency: "EUR" },
  { code: "BZ", name: "Belize", flag: "\u{1F1E7}\u{1F1FF}", dialCode: "+501", currency: "BZD" },
  { code: "BJ", name: "Benin", flag: "\u{1F1E7}\u{1F1EF}", dialCode: "+229", currency: "XOF" },
  { code: "BT", name: "Bhutan", flag: "\u{1F1E7}\u{1F1F9}", dialCode: "+975", currency: "BTN" },
  { code: "BO", name: "Bolivia", flag: "\u{1F1E7}\u{1F1F4}", dialCode: "+591", currency: "BOB" },
  { code: "BA", name: "Bosnia and Herzegovina", flag: "\u{1F1E7}\u{1F1E6}", dialCode: "+387", currency: "BAM", aliases: "Bosnia" },
  { code: "BW", name: "Botswana", flag: "\u{1F1E7}\u{1F1FC}", dialCode: "+267", currency: "BWP" },
  { code: "BR", name: "Brazil", flag: "\u{1F1E7}\u{1F1F7}", dialCode: "+55", currency: "BRL" },
  { code: "BN", name: "Brunei", flag: "\u{1F1E7}\u{1F1F3}", dialCode: "+673", currency: "BND" },
  { code: "BG", name: "Bulgaria", flag: "\u{1F1E7}\u{1F1EC}", dialCode: "+359", currency: "BGN" },
  { code: "BF", name: "Burkina Faso", flag: "\u{1F1E7}\u{1F1EB}", dialCode: "+226", currency: "XOF" },
  { code: "BI", name: "Burundi", flag: "\u{1F1E7}\u{1F1EE}", dialCode: "+257", currency: "BIF" },
  { code: "KH", name: "Cambodia", flag: "\u{1F1F0}\u{1F1ED}", dialCode: "+855", currency: "KHR" },
  { code: "CM", name: "Cameroon", flag: "\u{1F1E8}\u{1F1F2}", dialCode: "+237", currency: "XAF" },
  { code: "CA", name: "Canada", flag: "\u{1F1E8}\u{1F1E6}", dialCode: "+1", currency: "CAD" },
  { code: "CV", name: "Cape Verde", flag: "\u{1F1E8}\u{1F1FB}", dialCode: "+238", currency: "CVE", aliases: "Cabo Verde" },
  { code: "CF", name: "Central African Republic", flag: "\u{1F1E8}\u{1F1EB}", dialCode: "+236", currency: "XAF" },
  { code: "TD", name: "Chad", flag: "\u{1F1F9}\u{1F1E9}", dialCode: "+235", currency: "XAF" },
  { code: "CL", name: "Chile", flag: "\u{1F1E8}\u{1F1F1}", dialCode: "+56", currency: "CLP" },
  { code: "CN", name: "China", flag: "\u{1F1E8}\u{1F1F3}", dialCode: "+86", currency: "CNY" },
  { code: "CO", name: "Colombia", flag: "\u{1F1E8}\u{1F1F4}", dialCode: "+57", currency: "COP" },
  { code: "KM", name: "Comoros", flag: "\u{1F1F0}\u{1F1F2}", dialCode: "+269", currency: "KMF" },
  { code: "CG", name: "Congo", flag: "\u{1F1E8}\u{1F1EC}", dialCode: "+242", currency: "XAF", aliases: "Republic of the Congo" },
  { code: "CD", name: "Congo (DRC)", flag: "\u{1F1E8}\u{1F1E9}", dialCode: "+243", currency: "CDF", aliases: "Democratic Republic of the Congo DR Congo" },
  { code: "CR", name: "Costa Rica", flag: "\u{1F1E8}\u{1F1F7}", dialCode: "+506", currency: "CRC" },
  { code: "CI", name: "Cote d'Ivoire", flag: "\u{1F1E8}\u{1F1EE}", dialCode: "+225", currency: "XOF", aliases: "Ivory Coast" },
  { code: "HR", name: "Croatia", flag: "\u{1F1ED}\u{1F1F7}", dialCode: "+385", currency: "EUR" },
  { code: "CU", name: "Cuba", flag: "\u{1F1E8}\u{1F1FA}", dialCode: "+53", currency: "CUP" },
  { code: "CY", name: "Cyprus", flag: "\u{1F1E8}\u{1F1FE}", dialCode: "+357", currency: "EUR" },
  { code: "CZ", name: "Czech Republic", flag: "\u{1F1E8}\u{1F1FF}", dialCode: "+420", currency: "CZK", aliases: "Czechia" },
  { code: "DK", name: "Denmark", flag: "\u{1F1E9}\u{1F1F0}", dialCode: "+45", currency: "DKK" },
  { code: "DJ", name: "Djibouti", flag: "\u{1F1E9}\u{1F1EF}", dialCode: "+253", currency: "DJF" },
  { code: "DM", name: "Dominica", flag: "\u{1F1E9}\u{1F1F2}", dialCode: "+1-767", currency: "XCD" },
  { code: "DO", name: "Dominican Republic", flag: "\u{1F1E9}\u{1F1F4}", dialCode: "+1-809", currency: "DOP" },
  { code: "EC", name: "Ecuador", flag: "\u{1F1EA}\u{1F1E8}", dialCode: "+593", currency: "USD" },
  { code: "EG", name: "Egypt", flag: "\u{1F1EA}\u{1F1EC}", dialCode: "+20", currency: "EGP" },
  { code: "SV", name: "El Salvador", flag: "\u{1F1F8}\u{1F1FB}", dialCode: "+503", currency: "USD" },
  { code: "GQ", name: "Equatorial Guinea", flag: "\u{1F1EC}\u{1F1F6}", dialCode: "+240", currency: "XAF" },
  { code: "ER", name: "Eritrea", flag: "\u{1F1EA}\u{1F1F7}", dialCode: "+291", currency: "ERN" },
  { code: "EE", name: "Estonia", flag: "\u{1F1EA}\u{1F1EA}", dialCode: "+372", currency: "EUR" },
  { code: "SZ", name: "Eswatini", flag: "\u{1F1F8}\u{1F1FF}", dialCode: "+268", currency: "SZL", aliases: "Swaziland" },
  { code: "ET", name: "Ethiopia", flag: "\u{1F1EA}\u{1F1F9}", dialCode: "+251", currency: "ETB" },
  { code: "FJ", name: "Fiji", flag: "\u{1F1EB}\u{1F1EF}", dialCode: "+679", currency: "FJD" },
  { code: "FI", name: "Finland", flag: "\u{1F1EB}\u{1F1EE}", dialCode: "+358", currency: "EUR" },
  { code: "FR", name: "France", flag: "\u{1F1EB}\u{1F1F7}", dialCode: "+33", currency: "EUR" },
  { code: "GA", name: "Gabon", flag: "\u{1F1EC}\u{1F1E6}", dialCode: "+241", currency: "XAF" },
  { code: "GM", name: "Gambia", flag: "\u{1F1EC}\u{1F1F2}", dialCode: "+220", currency: "GMD" },
  { code: "GE", name: "Georgia", flag: "\u{1F1EC}\u{1F1EA}", dialCode: "+995", currency: "GEL" },
  { code: "DE", name: "Germany", flag: "\u{1F1E9}\u{1F1EA}", dialCode: "+49", currency: "EUR" },
  { code: "GH", name: "Ghana", flag: "\u{1F1EC}\u{1F1ED}", dialCode: "+233", currency: "GHS" },
  { code: "GR", name: "Greece", flag: "\u{1F1EC}\u{1F1F7}", dialCode: "+30", currency: "EUR" },
  { code: "GD", name: "Grenada", flag: "\u{1F1EC}\u{1F1E9}", dialCode: "+1-473", currency: "XCD" },
  { code: "GT", name: "Guatemala", flag: "\u{1F1EC}\u{1F1F9}", dialCode: "+502", currency: "GTQ" },
  { code: "GN", name: "Guinea", flag: "\u{1F1EC}\u{1F1F3}", dialCode: "+224", currency: "GNF" },
  { code: "GW", name: "Guinea-Bissau", flag: "\u{1F1EC}\u{1F1FC}", dialCode: "+245", currency: "XOF" },
  { code: "GY", name: "Guyana", flag: "\u{1F1EC}\u{1F1FE}", dialCode: "+592", currency: "GYD" },
  { code: "HT", name: "Haiti", flag: "\u{1F1ED}\u{1F1F9}", dialCode: "+509", currency: "HTG" },
  { code: "HN", name: "Honduras", flag: "\u{1F1ED}\u{1F1F3}", dialCode: "+504", currency: "HNL" },
  { code: "HU", name: "Hungary", flag: "\u{1F1ED}\u{1F1FA}", dialCode: "+36", currency: "HUF" },
  { code: "IS", name: "Iceland", flag: "\u{1F1EE}\u{1F1F8}", dialCode: "+354", currency: "ISK" },
  { code: "IN", name: "India", flag: "\u{1F1EE}\u{1F1F3}", dialCode: "+91", currency: "INR" },
  { code: "ID", name: "Indonesia", flag: "\u{1F1EE}\u{1F1E9}", dialCode: "+62", currency: "IDR" },
  { code: "IR", name: "Iran", flag: "\u{1F1EE}\u{1F1F7}", dialCode: "+98", currency: "IRR" },
  { code: "IQ", name: "Iraq", flag: "\u{1F1EE}\u{1F1F6}", dialCode: "+964", currency: "IQD" },
  { code: "IE", name: "Ireland", flag: "\u{1F1EE}\u{1F1EA}", dialCode: "+353", currency: "EUR" },
  { code: "IL", name: "Israel", flag: "\u{1F1EE}\u{1F1F1}", dialCode: "+972", currency: "ILS" },
  { code: "IT", name: "Italy", flag: "\u{1F1EE}\u{1F1F9}", dialCode: "+39", currency: "EUR" },
  { code: "JM", name: "Jamaica", flag: "\u{1F1EF}\u{1F1F2}", dialCode: "+1-876", currency: "JMD" },
  { code: "JP", name: "Japan", flag: "\u{1F1EF}\u{1F1F5}", dialCode: "+81", currency: "JPY" },
  { code: "JO", name: "Jordan", flag: "\u{1F1EF}\u{1F1F4}", dialCode: "+962", currency: "JOD" },
  { code: "KZ", name: "Kazakhstan", flag: "\u{1F1F0}\u{1F1FF}", dialCode: "+7", currency: "KZT" },
  { code: "KE", name: "Kenya", flag: "\u{1F1F0}\u{1F1EA}", dialCode: "+254", currency: "KES" },
  { code: "KI", name: "Kiribati", flag: "\u{1F1F0}\u{1F1EE}", dialCode: "+686", currency: "AUD" },
  { code: "KW", name: "Kuwait", flag: "\u{1F1F0}\u{1F1FC}", dialCode: "+965", currency: "KWD" },
  { code: "KG", name: "Kyrgyzstan", flag: "\u{1F1F0}\u{1F1EC}", dialCode: "+996", currency: "KGS" },
  { code: "LA", name: "Laos", flag: "\u{1F1F1}\u{1F1E6}", dialCode: "+856", currency: "LAK" },
  { code: "LV", name: "Latvia", flag: "\u{1F1F1}\u{1F1FB}", dialCode: "+371", currency: "EUR" },
  { code: "LB", name: "Lebanon", flag: "\u{1F1F1}\u{1F1E7}", dialCode: "+961", currency: "LBP" },
  { code: "LS", name: "Lesotho", flag: "\u{1F1F1}\u{1F1F8}", dialCode: "+266", currency: "LSL" },
  { code: "LR", name: "Liberia", flag: "\u{1F1F1}\u{1F1F7}", dialCode: "+231", currency: "LRD" },
  { code: "LY", name: "Libya", flag: "\u{1F1F1}\u{1F1FE}", dialCode: "+218", currency: "LYD" },
  { code: "LI", name: "Liechtenstein", flag: "\u{1F1F1}\u{1F1EE}", dialCode: "+423", currency: "CHF" },
  { code: "LT", name: "Lithuania", flag: "\u{1F1F1}\u{1F1F9}", dialCode: "+370", currency: "EUR" },
  { code: "LU", name: "Luxembourg", flag: "\u{1F1F1}\u{1F1FA}", dialCode: "+352", currency: "EUR" },
  { code: "MG", name: "Madagascar", flag: "\u{1F1F2}\u{1F1EC}", dialCode: "+261", currency: "MGA" },
  { code: "MW", name: "Malawi", flag: "\u{1F1F2}\u{1F1FC}", dialCode: "+265", currency: "MWK" },
  { code: "MY", name: "Malaysia", flag: "\u{1F1F2}\u{1F1FE}", dialCode: "+60", currency: "MYR" },
  { code: "MV", name: "Maldives", flag: "\u{1F1F2}\u{1F1FB}", dialCode: "+960", currency: "MVR" },
  { code: "ML", name: "Mali", flag: "\u{1F1F2}\u{1F1F1}", dialCode: "+223", currency: "XOF" },
  { code: "MT", name: "Malta", flag: "\u{1F1F2}\u{1F1F9}", dialCode: "+356", currency: "EUR" },
  { code: "MH", name: "Marshall Islands", flag: "\u{1F1F2}\u{1F1ED}", dialCode: "+692", currency: "USD" },
  { code: "MR", name: "Mauritania", flag: "\u{1F1F2}\u{1F1F7}", dialCode: "+222", currency: "MRU" },
  { code: "MU", name: "Mauritius", flag: "\u{1F1F2}\u{1F1FA}", dialCode: "+230", currency: "MUR" },
  { code: "MX", name: "Mexico", flag: "\u{1F1F2}\u{1F1FD}", dialCode: "+52", currency: "MXN" },
  { code: "FM", name: "Micronesia", flag: "\u{1F1EB}\u{1F1F2}", dialCode: "+691", currency: "USD" },
  { code: "MD", name: "Moldova", flag: "\u{1F1F2}\u{1F1E9}", dialCode: "+373", currency: "MDL" },
  { code: "MC", name: "Monaco", flag: "\u{1F1F2}\u{1F1E8}", dialCode: "+377", currency: "EUR" },
  { code: "MN", name: "Mongolia", flag: "\u{1F1F2}\u{1F1F3}", dialCode: "+976", currency: "MNT" },
  { code: "ME", name: "Montenegro", flag: "\u{1F1F2}\u{1F1EA}", dialCode: "+382", currency: "EUR" },
  { code: "MA", name: "Morocco", flag: "\u{1F1F2}\u{1F1E6}", dialCode: "+212", currency: "MAD" },
  { code: "MZ", name: "Mozambique", flag: "\u{1F1F2}\u{1F1FF}", dialCode: "+258", currency: "MZN" },
  { code: "MM", name: "Myanmar", flag: "\u{1F1F2}\u{1F1F2}", dialCode: "+95", currency: "MMK", aliases: "Burma" },
  { code: "NA", name: "Namibia", flag: "\u{1F1F3}\u{1F1E6}", dialCode: "+264", currency: "NAD" },
  { code: "NR", name: "Nauru", flag: "\u{1F1F3}\u{1F1F7}", dialCode: "+674", currency: "AUD" },
  { code: "NP", name: "Nepal", flag: "\u{1F1F3}\u{1F1F5}", dialCode: "+977", currency: "NPR" },
  { code: "NL", name: "Netherlands", flag: "\u{1F1F3}\u{1F1F1}", dialCode: "+31", currency: "EUR", aliases: "Holland" },
  { code: "NZ", name: "New Zealand", flag: "\u{1F1F3}\u{1F1FF}", dialCode: "+64", currency: "NZD" },
  { code: "NI", name: "Nicaragua", flag: "\u{1F1F3}\u{1F1EE}", dialCode: "+505", currency: "NIO" },
  { code: "NE", name: "Niger", flag: "\u{1F1F3}\u{1F1EA}", dialCode: "+227", currency: "XOF" },
  { code: "NG", name: "Nigeria", flag: "\u{1F1F3}\u{1F1EC}", dialCode: "+234", currency: "NGN" },
  { code: "KP", name: "North Korea", flag: "\u{1F1F0}\u{1F1F5}", dialCode: "+850", currency: "KPW" },
  { code: "MK", name: "North Macedonia", flag: "\u{1F1F2}\u{1F1F0}", dialCode: "+389", currency: "MKD", aliases: "Macedonia" },
  { code: "NO", name: "Norway", flag: "\u{1F1F3}\u{1F1F4}", dialCode: "+47", currency: "NOK" },
  { code: "OM", name: "Oman", flag: "\u{1F1F4}\u{1F1F2}", dialCode: "+968", currency: "OMR" },
  { code: "PK", name: "Pakistan", flag: "\u{1F1F5}\u{1F1F0}", dialCode: "+92", currency: "PKR" },
  { code: "PW", name: "Palau", flag: "\u{1F1F5}\u{1F1FC}", dialCode: "+680", currency: "USD" },
  { code: "PS", name: "Palestine", flag: "\u{1F1F5}\u{1F1F8}", dialCode: "+970", currency: "ILS" },
  { code: "PA", name: "Panama", flag: "\u{1F1F5}\u{1F1E6}", dialCode: "+507", currency: "PAB" },
  { code: "PG", name: "Papua New Guinea", flag: "\u{1F1F5}\u{1F1EC}", dialCode: "+675", currency: "PGK" },
  { code: "PY", name: "Paraguay", flag: "\u{1F1F5}\u{1F1FE}", dialCode: "+595", currency: "PYG" },
  { code: "PE", name: "Peru", flag: "\u{1F1F5}\u{1F1EA}", dialCode: "+51", currency: "PEN" },
  { code: "PH", name: "Philippines", flag: "\u{1F1F5}\u{1F1ED}", dialCode: "+63", currency: "PHP" },
  { code: "PL", name: "Poland", flag: "\u{1F1F5}\u{1F1F1}", dialCode: "+48", currency: "PLN" },
  { code: "PT", name: "Portugal", flag: "\u{1F1F5}\u{1F1F9}", dialCode: "+351", currency: "EUR" },
  { code: "QA", name: "Qatar", flag: "\u{1F1F6}\u{1F1E6}", dialCode: "+974", currency: "QAR" },
  { code: "RO", name: "Romania", flag: "\u{1F1F7}\u{1F1F4}", dialCode: "+40", currency: "RON" },
  { code: "RU", name: "Russia", flag: "\u{1F1F7}\u{1F1FA}", dialCode: "+7", currency: "RUB" },
  { code: "RW", name: "Rwanda", flag: "\u{1F1F7}\u{1F1FC}", dialCode: "+250", currency: "RWF" },
  { code: "KN", name: "Saint Kitts and Nevis", flag: "\u{1F1F0}\u{1F1F3}", dialCode: "+1-869", currency: "XCD", aliases: "Saint Kitts" },
  { code: "LC", name: "Saint Lucia", flag: "\u{1F1F1}\u{1F1E8}", dialCode: "+1-758", currency: "XCD" },
  { code: "VC", name: "Saint Vincent and the Grenadines", flag: "\u{1F1FB}\u{1F1E8}", dialCode: "+1-784", currency: "XCD", aliases: "Saint Vincent" },
  { code: "WS", name: "Samoa", flag: "\u{1F1FC}\u{1F1F8}", dialCode: "+685", currency: "WST" },
  { code: "SM", name: "San Marino", flag: "\u{1F1F8}\u{1F1F2}", dialCode: "+378", currency: "EUR" },
  { code: "ST", name: "Sao Tome and Principe", flag: "\u{1F1F8}\u{1F1F9}", dialCode: "+239", currency: "STN", aliases: "Sao Tome" },
  { code: "SA", name: "Saudi Arabia", flag: "\u{1F1F8}\u{1F1E6}", dialCode: "+966", currency: "SAR", aliases: "KSA" },
  { code: "SN", name: "Senegal", flag: "\u{1F1F8}\u{1F1F3}", dialCode: "+221", currency: "XOF" },
  { code: "RS", name: "Serbia", flag: "\u{1F1F7}\u{1F1F8}", dialCode: "+381", currency: "RSD" },
  { code: "SC", name: "Seychelles", flag: "\u{1F1F8}\u{1F1E8}", dialCode: "+248", currency: "SCR" },
  { code: "SL", name: "Sierra Leone", flag: "\u{1F1F8}\u{1F1F1}", dialCode: "+232", currency: "SLE" },
  { code: "SG", name: "Singapore", flag: "\u{1F1F8}\u{1F1EC}", dialCode: "+65", currency: "SGD" },
  { code: "SK", name: "Slovakia", flag: "\u{1F1F8}\u{1F1F0}", dialCode: "+421", currency: "EUR" },
  { code: "SI", name: "Slovenia", flag: "\u{1F1F8}\u{1F1EE}", dialCode: "+386", currency: "EUR" },
  { code: "SB", name: "Solomon Islands", flag: "\u{1F1F8}\u{1F1E7}", dialCode: "+677", currency: "SBD" },
  { code: "SO", name: "Somalia", flag: "\u{1F1F8}\u{1F1F4}", dialCode: "+252", currency: "SOS" },
  { code: "ZA", name: "South Africa", flag: "\u{1F1FF}\u{1F1E6}", dialCode: "+27", currency: "ZAR" },
  { code: "KR", name: "South Korea", flag: "\u{1F1F0}\u{1F1F7}", dialCode: "+82", currency: "KRW", aliases: "Korea" },
  { code: "SS", name: "South Sudan", flag: "\u{1F1F8}\u{1F1F8}", dialCode: "+211", currency: "SSP" },
  { code: "ES", name: "Spain", flag: "\u{1F1EA}\u{1F1F8}", dialCode: "+34", currency: "EUR" },
  { code: "LK", name: "Sri Lanka", flag: "\u{1F1F1}\u{1F1F0}", dialCode: "+94", currency: "LKR" },
  { code: "SD", name: "Sudan", flag: "\u{1F1F8}\u{1F1E9}", dialCode: "+249", currency: "SDG" },
  { code: "SR", name: "Suriname", flag: "\u{1F1F8}\u{1F1F7}", dialCode: "+597", currency: "SRD" },
  { code: "SE", name: "Sweden", flag: "\u{1F1F8}\u{1F1EA}", dialCode: "+46", currency: "SEK" },
  { code: "CH", name: "Switzerland", flag: "\u{1F1E8}\u{1F1ED}", dialCode: "+41", currency: "CHF" },
  { code: "SY", name: "Syria", flag: "\u{1F1F8}\u{1F1FE}", dialCode: "+963", currency: "SYP" },
  { code: "TJ", name: "Tajikistan", flag: "\u{1F1F9}\u{1F1EF}", dialCode: "+992", currency: "TJS" },
  { code: "TZ", name: "Tanzania", flag: "\u{1F1F9}\u{1F1FF}", dialCode: "+255", currency: "TZS" },
  { code: "TH", name: "Thailand", flag: "\u{1F1F9}\u{1F1ED}", dialCode: "+66", currency: "THB" },
  { code: "TL", name: "Timor-Leste", flag: "\u{1F1F9}\u{1F1F1}", dialCode: "+670", currency: "USD", aliases: "East Timor" },
  { code: "TG", name: "Togo", flag: "\u{1F1F9}\u{1F1EC}", dialCode: "+228", currency: "XOF" },
  { code: "TO", name: "Tonga", flag: "\u{1F1F9}\u{1F1F4}", dialCode: "+676", currency: "TOP" },
  { code: "TT", name: "Trinidad and Tobago", flag: "\u{1F1F9}\u{1F1F9}", dialCode: "+1-868", currency: "TTD" },
  { code: "TN", name: "Tunisia", flag: "\u{1F1F9}\u{1F1F3}", dialCode: "+216", currency: "TND" },
  { code: "TR", name: "Turkey", flag: "\u{1F1F9}\u{1F1F7}", dialCode: "+90", currency: "TRY", aliases: "Turkiye" },
  { code: "TM", name: "Turkmenistan", flag: "\u{1F1F9}\u{1F1F2}", dialCode: "+993", currency: "TMT" },
  { code: "TV", name: "Tuvalu", flag: "\u{1F1F9}\u{1F1FB}", dialCode: "+688", currency: "AUD" },
  { code: "AE", name: "UAE", flag: "\u{1F1E6}\u{1F1EA}", dialCode: "+971", currency: "AED", aliases: "United Arab Emirates Dubai Abu Dhabi" },
  { code: "UG", name: "Uganda", flag: "\u{1F1FA}\u{1F1EC}", dialCode: "+256", currency: "UGX" },
  { code: "UA", name: "Ukraine", flag: "\u{1F1FA}\u{1F1E6}", dialCode: "+380", currency: "UAH" },
  { code: "GB", name: "United Kingdom", flag: "\u{1F1EC}\u{1F1E7}", dialCode: "+44", currency: "GBP", aliases: "UK Britain England" },
  { code: "UY", name: "Uruguay", flag: "\u{1F1FA}\u{1F1FE}", dialCode: "+598", currency: "UYU" },
  { code: "US", name: "USA", flag: "\u{1F1FA}\u{1F1F8}", dialCode: "+1", currency: "USD", aliases: "United States America" },
  { code: "UZ", name: "Uzbekistan", flag: "\u{1F1FA}\u{1F1FF}", dialCode: "+998", currency: "UZS" },
  { code: "VU", name: "Vanuatu", flag: "\u{1F1FB}\u{1F1FA}", dialCode: "+678", currency: "VUV" },
  { code: "VA", name: "Vatican City", flag: "\u{1F1FB}\u{1F1E6}", dialCode: "+379", currency: "EUR", aliases: "Holy See" },
  { code: "VE", name: "Venezuela", flag: "\u{1F1FB}\u{1F1EA}", dialCode: "+58", currency: "VES" },
  { code: "VN", name: "Vietnam", flag: "\u{1F1FB}\u{1F1F3}", dialCode: "+84", currency: "VND" },
  { code: "YE", name: "Yemen", flag: "\u{1F1FE}\u{1F1EA}", dialCode: "+967", currency: "YER" },
  { code: "ZM", name: "Zambia", flag: "\u{1F1FF}\u{1F1F2}", dialCode: "+260", currency: "ZMW" },
  { code: "ZW", name: "Zimbabwe", flag: "\u{1F1FF}\u{1F1FC}", dialCode: "+263", currency: "ZWL" }
];
var ALL_COUNTRIES2 = [...RAW_195_COUNTRIES_DATA].sort(
  (a, b) => a.name.localeCompare(b.name)
);
var DEFAULT_COUNTRY = ALL_COUNTRIES2.find((c) => c.code === "AE") ?? ALL_COUNTRIES2[0];
function findCountryByCode(code) {
  if (!code) return null;
  return ALL_COUNTRIES2.find((c) => c.code.toUpperCase() === code.toUpperCase()) ?? null;
}
var PRIMARY_COUNTRY_BY_CURRENCY = {
  USD: "US",
  EUR: "FR",
  GBP: "GB",
  AUD: "AU",
  NZD: "NZ",
  CHF: "CH",
  PKR: "PK",
  AED: "AE",
  INR: "IN",
  SAR: "SA"
};
function findCountryByQuery(query) {
  if (!query) return null;
  const normalized = query.trim().toLowerCase();
  if (!normalized) return null;
  const primaryCode = PRIMARY_COUNTRY_BY_CURRENCY[normalized.toUpperCase()];
  return ALL_COUNTRIES2.find((c) => c.code.toLowerCase() === normalized) ?? ALL_COUNTRIES2.find((c) => c.name.toLowerCase() === normalized) ?? ALL_COUNTRIES2.find(
    (c) => (c.aliases ?? "").toLowerCase().split(/\s+/).includes(normalized)
  ) ?? (primaryCode ? findCountryByCode(primaryCode) : null) ?? ALL_COUNTRIES2.find((c) => c.currency.toLowerCase() === normalized) ?? null;
}

// src/data/countryCityAreasData.ts
var COUNTRY_CITIES_MAP = {
  PK: [
    {
      name: "Karachi",
      lat: 24.8607,
      lng: 67.0011,
      areas: [
        { name: "Clifton", lat: 24.8138, lng: 67.0299 },
        { name: "DHA Karachi", lat: 24.8048, lng: 67.0642 },
        { name: "Gulshan-e-Iqbal", lat: 24.9204, lng: 67.0882 },
        { name: "Saddar Karachi", lat: 24.8609, lng: 67.0261 },
        { name: "PECHS", lat: 24.8719, lng: 67.0596 },
        { name: "North Nazimabad", lat: 24.9372, lng: 67.0422 },
        { name: "Bahria Town Karachi", lat: 25.0067, lng: 67.3347 },
        { name: "Korangi", lat: 24.8351, lng: 67.1319 }
      ]
    },
    {
      name: "Lahore",
      lat: 31.5204,
      lng: 74.3587,
      areas: [
        { name: "DHA Lahore", lat: 31.4718, lng: 74.4085 },
        { name: "Gulberg", lat: 31.5102, lng: 74.3441 },
        { name: "Model Town", lat: 31.4836, lng: 74.3257 },
        { name: "Johar Town", lat: 31.4697, lng: 74.2728 },
        { name: "Bahria Town Lahore", lat: 31.3679, lng: 74.1803 },
        { name: "Lahore Cantt", lat: 31.5194, lng: 74.3821 },
        { name: "Allama Iqbal Town", lat: 31.5125, lng: 74.2845 }
      ]
    },
    {
      name: "Islamabad",
      lat: 33.6844,
      lng: 73.0479,
      areas: [
        { name: "F-6 Markaz", lat: 33.7294, lng: 73.0757 },
        { name: "F-7 Markaz (Jinnah Super)", lat: 33.7215, lng: 73.0561 },
        { name: "F-10 Markaz", lat: 33.6941, lng: 73.0114 },
        { name: "G-9 Markaz", lat: 33.6889, lng: 73.0332 },
        { name: "Blue Area", lat: 33.7077, lng: 73.0501 },
        { name: "DHA Islamabad", lat: 33.5356, lng: 73.1536 },
        { name: "Bahria Enclave", lat: 33.6949, lng: 73.2261 }
      ]
    },
    {
      name: "Rawalpindi",
      lat: 33.5651,
      lng: 73.0169,
      areas: [
        { name: "Saddar Rawalpindi", lat: 33.5973, lng: 73.0519 },
        { name: "Bahria Town Rawalpindi", lat: 33.5223, lng: 73.1004 },
        { name: "Chaklala Scheme III", lat: 33.5831, lng: 73.0842 },
        { name: "Satellite Town", lat: 33.6352, lng: 73.0686 },
        { name: "Peshawar Road", lat: 33.6095, lng: 72.9998 }
      ]
    },
    {
      name: "Faisalabad",
      lat: 31.4504,
      lng: 73.135,
      areas: [
        { name: "D Ground", lat: 31.4095, lng: 73.1066 },
        { name: "Peoples Colony", lat: 31.4111, lng: 73.1128 },
        { name: "Madina Town", lat: 31.4257, lng: 73.1202 },
        { name: "Canal Road", lat: 31.4381, lng: 73.1369 }
      ]
    },
    {
      name: "Multan",
      lat: 30.1575,
      lng: 71.5249,
      areas: [
        { name: "Model Town Multan", lat: 30.1972, lng: 71.4712 },
        { name: "Gulgasht Colony", lat: 30.2225, lng: 71.4727 },
        { name: "Multan Cantt", lat: 30.1815, lng: 71.4375 },
        { name: "DHA Multan", lat: 30.2588, lng: 71.5517 }
      ]
    },
    {
      name: "Hyderabad",
      lat: 25.396,
      lng: 68.3578,
      areas: [
        { name: "Latifabad", lat: 25.3679, lng: 68.3489 },
        { name: "Qasimabad", lat: 25.3917, lng: 68.3292 },
        { name: "Saddar Hyderabad", lat: 25.3948, lng: 68.3682 }
      ]
    },
    {
      name: "Peshawar",
      lat: 34.0151,
      lng: 71.5249,
      areas: [
        { name: "Hayatabad", lat: 33.9913, lng: 71.4488 },
        { name: "University Town", lat: 34.0014, lng: 71.4979 },
        { name: "Saddar Peshawar", lat: 34.0061, lng: 71.5432 }
      ]
    },
    {
      name: "Quetta",
      lat: 30.1798,
      lng: 66.975,
      areas: [
        { name: "Jinnah Road", lat: 30.1832, lng: 66.9987 },
        { name: "Satellite Town Quetta", lat: 30.1614, lng: 67.0221 },
        { name: "Cantt Quetta", lat: 30.2094, lng: 67.0154 }
      ]
    }
  ],
  AE: [
    {
      name: "Dubai",
      lat: 25.2048,
      lng: 55.2708,
      areas: [
        { name: "Downtown Dubai", lat: 25.1972, lng: 55.2744 },
        { name: "Dubai Marina", lat: 25.0805, lng: 55.1403 },
        { name: "Deira", lat: 25.2712, lng: 55.3292 },
        { name: "Jumeirah", lat: 25.2084, lng: 55.2471 },
        { name: "Business Bay", lat: 25.1851, lng: 55.2654 },
        { name: "Al Barsha", lat: 25.1128, lng: 55.2006 },
        { name: "Bur Dubai", lat: 25.2529, lng: 55.2974 },
        { name: "JLT (Jumeirah Lakes Towers)", lat: 25.0695, lng: 55.1419 },
        { name: "Karama", lat: 25.2422, lng: 55.3026 }
      ]
    },
    {
      name: "Abu Dhabi",
      lat: 24.4539,
      lng: 54.3773,
      areas: [
        { name: "Al Khalidiyah", lat: 24.4672, lng: 54.3491 },
        { name: "Corniche Area", lat: 24.4822, lng: 54.3551 },
        { name: "Al Reem Island", lat: 24.4963, lng: 54.4052 },
        { name: "Khalifa City", lat: 24.4235, lng: 54.5761 },
        { name: "Mussafah", lat: 24.3667, lng: 54.4856 },
        { name: "Yas Island", lat: 24.4888, lng: 54.6027 }
      ]
    },
    {
      name: "Sharjah",
      lat: 25.3463,
      lng: 55.4209,
      areas: [
        { name: "Al Majaz", lat: 25.3291, lng: 55.3886 },
        { name: "Al Nahda Sharjah", lat: 25.3054, lng: 55.3765 },
        { name: "Al Khan", lat: 25.3249, lng: 55.3674 },
        { name: "Muwaileh", lat: 25.3099, lng: 55.4593 },
        { name: "Al Qasimia", lat: 25.3452, lng: 55.3976 }
      ]
    },
    {
      name: "Ajman",
      lat: 25.4052,
      lng: 55.5136,
      areas: [
        { name: "Al Nuaimiya", lat: 25.3995, lng: 55.4487 },
        { name: "Al Rashidiya", lat: 25.3971, lng: 55.4449 },
        { name: "Al Jurf", lat: 25.4241, lng: 55.5174 },
        { name: "Ajman Corniche", lat: 25.4173, lng: 55.4328 }
      ]
    },
    {
      name: "Ras Al Khaimah",
      lat: 25.8007,
      lng: 55.9762,
      areas: [
        { name: "Al Nakheel RAK", lat: 25.7924, lng: 55.9631 },
        { name: "Al Hamra Village", lat: 25.6967, lng: 55.7867 },
        { name: "Khuzam", lat: 25.7581, lng: 55.9653 }
      ]
    },
    {
      name: "Fujairah",
      lat: 25.1288,
      lng: 56.3265,
      areas: [
        { name: "Fujairah City Center", lat: 25.1288, lng: 56.3265 },
        { name: "Al Faseel", lat: 25.1462, lng: 56.3424 }
      ]
    },
    {
      name: "Umm Al Quwain",
      lat: 25.5647,
      lng: 55.5552,
      areas: [
        { name: "Al Salamah", lat: 25.5249, lng: 55.5681 },
        { name: "Old Town UAQ", lat: 25.5812, lng: 55.5644 }
      ]
    }
  ],
  AF: [
    {
      name: "Kabul",
      lat: 34.5553,
      lng: 69.2075,
      areas: [
        { name: "Shahr-e-Naw", lat: 34.5341, lng: 69.1725 },
        { name: "Wazir Akbar Khan", lat: 34.5364, lng: 69.1856 },
        { name: "Karte Char", lat: 34.5132, lng: 69.1381 },
        { name: "Karte Se", lat: 34.5021, lng: 69.1462 },
        { name: "Khair Khana", lat: 34.5819, lng: 69.1394 },
        { name: "Dashte Barchi", lat: 34.4995, lng: 69.0837 },
        { name: "Macroryan", lat: 34.5284, lng: 69.2031 }
      ]
    },
    {
      name: "Herat",
      lat: 34.3529,
      lng: 62.204,
      areas: [
        { name: "Shahr-e-Naw Herat", lat: 34.3489, lng: 62.2015 },
        { name: "Jabraiel", lat: 34.3712, lng: 62.1422 },
        { name: "Injeel", lat: 34.3318, lng: 62.2261 },
        { name: "Guzara", lat: 34.2121, lng: 62.2165 }
      ]
    },
    {
      name: "Kandahar",
      lat: 31.6289,
      lng: 65.7372,
      areas: [
        { name: "Aino Mina", lat: 31.6524, lng: 65.7921 },
        { name: "Shahr-e-Naw Kandahar", lat: 31.6184, lng: 65.7124 },
        { name: "Mirwais Mina", lat: 31.6085, lng: 65.6612 },
        { name: "Dand", lat: 31.5649, lng: 65.7014 }
      ]
    },
    {
      name: "Mazar-i-Sharif",
      lat: 36.709,
      lng: 67.1109,
      areas: [
        { name: "Shahr-e-Naw Mazar", lat: 36.7072, lng: 67.1112 },
        { name: "Karte Solh", lat: 36.6951, lng: 67.1318 },
        { name: "Balkh Gate", lat: 36.7152, lng: 67.0875 }
      ]
    },
    {
      name: "Jalalabad",
      lat: 34.4303,
      lng: 70.4534,
      areas: [
        { name: "Jalalabad City Center", lat: 34.4265, lng: 70.4515 },
        { name: "Behsood", lat: 34.4488, lng: 70.4641 },
        { name: "Farm Ada", lat: 34.4021, lng: 70.4711 }
      ]
    }
  ],
  SA: [
    {
      name: "Riyadh",
      lat: 24.7136,
      lng: 46.6753,
      areas: [
        { name: "Al Olaya", lat: 24.6993, lng: 46.6837 },
        { name: "Al Malaz", lat: 24.6641, lng: 46.7367 },
        { name: "Al Murabba", lat: 24.6512, lng: 46.7104 },
        { name: "Al Nakheel", lat: 24.7483, lng: 46.6251 }
      ]
    },
    {
      name: "Jeddah",
      lat: 21.4858,
      lng: 39.1925,
      areas: [
        { name: "Al Hamra", lat: 21.5169, lng: 39.1665 },
        { name: "Al Rawdah", lat: 21.5612, lng: 39.1512 },
        { name: "Al Balad", lat: 21.4867, lng: 39.1869 },
        { name: "Corniche Jeddah", lat: 21.5844, lng: 39.1088 }
      ]
    },
    {
      name: "Dammam",
      lat: 26.4207,
      lng: 50.0888,
      areas: [
        { name: "Al Faisaliyah", lat: 26.3921, lng: 50.0442 },
        { name: "Al Shati", lat: 26.4581, lng: 50.1197 },
        { name: "Al Mazruiyah", lat: 26.4375, lng: 50.1165 }
      ]
    }
  ],
  IN: [
    {
      name: "Mumbai",
      lat: 19.076,
      lng: 72.8777,
      areas: [
        { name: "Bandra", lat: 19.0596, lng: 72.8295 },
        { name: "Andheri", lat: 19.1136, lng: 72.8697 },
        { name: "Colaba", lat: 18.9067, lng: 72.8147 },
        { name: "Powai", lat: 19.1176, lng: 72.906 }
      ]
    },
    {
      name: "New Delhi",
      lat: 28.6139,
      lng: 77.209,
      areas: [
        { name: "Connaught Place", lat: 28.6315, lng: 77.2167 },
        { name: "South Extension", lat: 28.5672, lng: 77.2238 },
        { name: "Saket", lat: 28.5245, lng: 77.2066 },
        { name: "Dwarka", lat: 28.5921, lng: 77.046 }
      ]
    },
    {
      name: "Bengaluru",
      lat: 12.9716,
      lng: 77.5946,
      areas: [
        { name: "Indiranagar", lat: 12.9784, lng: 77.6408 },
        { name: "Koramangala", lat: 12.9352, lng: 77.6245 },
        { name: "Whitefield", lat: 12.9698, lng: 77.75 }
      ]
    },
    {
      name: "Hyderabad",
      lat: 17.385,
      lng: 78.4867,
      areas: [
        { name: "Banjara Hills", lat: 17.4156, lng: 78.4347 },
        { name: "Gachibowli", lat: 17.4401, lng: 78.3489 },
        { name: "Hitech City", lat: 17.4435, lng: 78.3772 }
      ]
    }
  ],
  GB: [
    {
      name: "London",
      lat: 51.5072,
      lng: -0.1276,
      areas: [
        { name: "Central London (Westminster)", lat: 51.4975, lng: -0.1357 },
        { name: "Canary Wharf", lat: 51.5054, lng: -0.0235 },
        { name: "Camden", lat: 51.539, lng: -0.1426 },
        { name: "Kensington", lat: 51.4991, lng: -0.1938 }
      ]
    },
    {
      name: "Manchester",
      lat: 53.4808,
      lng: -2.2426,
      areas: [
        { name: "Manchester City Centre", lat: 53.4808, lng: -2.2426 },
        { name: "Salford Quays", lat: 53.4721, lng: -2.2974 },
        { name: "Didsbury", lat: 53.4172, lng: -2.2314 }
      ]
    },
    {
      name: "Birmingham",
      lat: 52.4862,
      lng: -1.8904,
      areas: [
        { name: "Birmingham City Centre", lat: 52.4862, lng: -1.8904 },
        { name: "Edgbaston", lat: 52.4666, lng: -1.9165 },
        { name: "Solihull", lat: 52.4128, lng: -1.7782 }
      ]
    }
  ],
  US: [
    {
      name: "New York",
      lat: 40.7128,
      lng: -74.006,
      areas: [
        { name: "Manhattan", lat: 40.7831, lng: -73.9712 },
        { name: "Brooklyn", lat: 40.6782, lng: -73.9442 },
        { name: "Queens", lat: 40.7282, lng: -73.7949 }
      ]
    },
    {
      name: "Los Angeles",
      lat: 34.0522,
      lng: -118.2437,
      areas: [
        { name: "Downtown LA", lat: 34.0407, lng: -118.2468 },
        { name: "Beverly Hills", lat: 34.0736, lng: -118.4004 },
        { name: "Santa Monica", lat: 34.0195, lng: -118.4912 }
      ]
    },
    {
      name: "Chicago",
      lat: 41.8781,
      lng: -87.6298,
      areas: [
        { name: "The Loop", lat: 41.8786, lng: -87.6251 },
        { name: "Lincoln Park", lat: 41.9214, lng: -87.6513 }
      ]
    }
  ],
  QA: [
    {
      name: "Doha",
      lat: 25.2854,
      lng: 51.531,
      areas: [
        { name: "West Bay", lat: 25.3264, lng: 51.5293 },
        { name: "The Pearl-Qatar", lat: 25.3712, lng: 51.5515 },
        { name: "Al Sadd", lat: 25.2845, lng: 51.5037 },
        { name: "Msheireb Downtown", lat: 25.2869, lng: 51.5278 }
      ]
    },
    {
      name: "Al Wakrah",
      lat: 25.1659,
      lng: 51.5976,
      areas: [
        { name: "Al Wakrah Center", lat: 25.1715, lng: 51.6031 },
        { name: "Al Wukair", lat: 25.1544, lng: 51.5389 }
      ]
    }
  ],
  KW: [
    {
      name: "Kuwait City",
      lat: 29.3759,
      lng: 47.9774,
      areas: [
        { name: "Salmiya", lat: 29.3338, lng: 48.0761 },
        { name: "Hawalli", lat: 29.3328, lng: 48.0286 },
        { name: "Sharq", lat: 29.3834, lng: 47.9912 }
      ]
    }
  ],
  OM: [
    {
      name: "Muscat",
      lat: 23.588,
      lng: 58.3829,
      areas: [
        { name: "Qurum", lat: 23.6197, lng: 58.4773 },
        { name: "Al Khuwair", lat: 23.5919, lng: 58.4191 },
        { name: "Muttrah", lat: 23.6213, lng: 58.5678 },
        { name: "Seeb", lat: 23.6703, lng: 58.1891 }
      ]
    },
    {
      name: "Salalah",
      lat: 17.0151,
      lng: 54.0924,
      areas: [
        { name: "Al Haffa", lat: 17.0018, lng: 54.1045 },
        { name: "Saadah", lat: 17.0581, lng: 54.1614 }
      ]
    }
  ],
  BH: [
    {
      name: "Manama",
      lat: 26.2285,
      lng: 50.586,
      areas: [
        { name: "Juffair", lat: 26.2134, lng: 50.6085 },
        { name: "Seef District", lat: 26.2355, lng: 50.5359 },
        { name: "Adliya", lat: 26.2143, lng: 50.5863 }
      ]
    }
  ],
  BD: [
    {
      name: "Dhaka",
      lat: 23.8103,
      lng: 90.4125,
      areas: [
        { name: "Gulshan", lat: 23.7925, lng: 90.4078 },
        { name: "Banani", lat: 23.7937, lng: 90.4066 },
        { name: "Dhanmondi", lat: 23.7461, lng: 90.3742 },
        { name: "Uttara", lat: 23.8759, lng: 90.3795 }
      ]
    },
    {
      name: "Chittagong",
      lat: 22.3569,
      lng: 91.7832,
      areas: [
        { name: "Agrabad", lat: 22.3237, lng: 91.8132 },
        { name: "Nasirabad", lat: 22.3646, lng: 91.8229 }
      ]
    }
  ],
  TR: [
    {
      name: "Istanbul",
      lat: 41.0082,
      lng: 28.9784,
      areas: [
        { name: "Taksim / Beyoglu", lat: 41.0369, lng: 28.985 },
        { name: "Kadikoy", lat: 40.9903, lng: 29.0291 },
        { name: "Besiktas", lat: 41.0422, lng: 29.0067 }
      ]
    },
    {
      name: "Ankara",
      lat: 39.9334,
      lng: 32.8597,
      areas: [
        { name: "Cankaya", lat: 39.9035, lng: 32.8597 },
        { name: "Kizilay", lat: 39.9208, lng: 32.8541 }
      ]
    }
  ],
  EG: [
    {
      name: "Cairo",
      lat: 30.0444,
      lng: 31.2357,
      areas: [
        { name: "Zamalek", lat: 30.0609, lng: 31.2197 },
        { name: "Maadi", lat: 29.9602, lng: 31.2569 },
        { name: "New Cairo", lat: 30.0074, lng: 31.4913 }
      ]
    },
    {
      name: "Alexandria",
      lat: 31.2001,
      lng: 29.9187,
      areas: [
        { name: "Smouha", lat: 31.2156, lng: 29.9461 },
        { name: "Stanley", lat: 31.2345, lng: 29.9511 }
      ]
    }
  ],
  IR: [
    {
      name: "Tehran",
      lat: 35.6892,
      lng: 51.389,
      areas: [
        { name: "Tajrish", lat: 35.8045, lng: 51.4275 },
        { name: "Vanak", lat: 35.7575, lng: 51.41 },
        { name: "Saadat Abad", lat: 35.7782, lng: 51.3742 }
      ]
    },
    {
      name: "Mashhad",
      lat: 36.2605,
      lng: 59.6168,
      areas: [
        { name: "Vakilabad", lat: 36.3236, lng: 59.4962 },
        { name: "Ahmadabad", lat: 36.2869, lng: 59.5691 }
      ]
    }
  ],
  IQ: [
    {
      name: "Baghdad",
      lat: 33.3152,
      lng: 44.3661,
      areas: [
        { name: "Al Mansour", lat: 33.3128, lng: 44.3435 },
        { name: "Karrada", lat: 33.3037, lng: 44.4265 }
      ]
    },
    {
      name: "Erbil",
      lat: 36.1911,
      lng: 44.0092,
      areas: [
        { name: "Empire World", lat: 36.1972, lng: 43.9721 },
        { name: "Ankawa", lat: 36.2248, lng: 43.9971 }
      ]
    }
  ],
  CA: [
    {
      name: "Toronto",
      lat: 43.6532,
      lng: -79.3832,
      areas: [
        { name: "Downtown Toronto", lat: 43.6511, lng: -79.3837 },
        { name: "North York", lat: 43.7615, lng: -79.4111 },
        { name: "Scarborough", lat: 43.7764, lng: -79.2318 }
      ]
    },
    {
      name: "Vancouver",
      lat: 49.2827,
      lng: -123.1207,
      areas: [
        { name: "Downtown Vancouver", lat: 49.2827, lng: -123.1207 },
        { name: "Burnaby", lat: 49.2488, lng: -122.9805 }
      ]
    }
  ],
  AU: [
    {
      name: "Sydney",
      lat: -33.8688,
      lng: 151.2093,
      areas: [
        { name: "Sydney CBD", lat: -33.8688, lng: 151.2093 },
        { name: "Parramatta", lat: -33.815, lng: 151.0011 }
      ]
    },
    {
      name: "Melbourne",
      lat: -37.8136,
      lng: 144.9631,
      areas: [
        { name: "Melbourne CBD", lat: -37.8136, lng: 144.9631 },
        { name: "Southbank", lat: -37.8226, lng: 144.9632 }
      ]
    }
  ],
  MY: [
    {
      name: "Kuala Lumpur",
      lat: 3.139,
      lng: 101.6869,
      areas: [
        { name: "KLCC / Bukit Bintang", lat: 3.1478, lng: 101.7131 },
        { name: "Bangsar", lat: 3.1292, lng: 101.6789 },
        { name: "Mont Kiara", lat: 3.1684, lng: 101.6518 }
      ]
    }
  ]
};
function getCitiesForCountry(countryCode, countryName) {
  const code = (countryCode ?? "").trim().toUpperCase();
  if (!code) return [];
  const exact = COUNTRY_CITIES_MAP[code];
  if (exact && exact.length > 0) return exact;
  const label = (countryName ?? code).trim();
  return [
    {
      name: `${label} Capital / Central City`,
      lat: 25,
      lng: 45,
      areas: [
        { name: "Central Business District", lat: 25, lng: 45 },
        { name: "North District", lat: 25.04, lng: 45.02 },
        { name: "South District", lat: 24.96, lng: 44.98 }
      ]
    },
    {
      name: `${label} Commercial Hub`,
      lat: 25.08,
      lng: 45.06,
      areas: [
        { name: "Main Market Zone", lat: 25.08, lng: 45.06 },
        { name: "Industrial & Logistics Zone", lat: 25.1, lng: 45.09 }
      ]
    }
  ];
}

// src/utils/countryMatching.ts
var DIAL_CODE_COUNTRIES = [...ALL_COUNTRIES2].map((c) => ({
  code: c.code.toUpperCase(),
  dialDigits: c.dialCode.replace(/\D/g, "")
})).filter((x) => x.dialDigits.length > 0).sort((a, b) => b.dialDigits.length - a.dialDigits.length);
var KNOWN_CITY_TO_COUNTRY_ISO = {
  dubai: "AE",
  "abu dhabi": "AE",
  abudhabi: "AE",
  sharjah: "AE",
  ajman: "AE",
  "al ain": "AE",
  alain: "AE",
  "ras al khaimah": "AE",
  fujairah: "AE",
  "umm al quwain": "AE",
  karachi: "PK",
  lahore: "PK",
  islamabad: "PK",
  rawalpindi: "PK",
  faisalabad: "PK",
  multan: "PK",
  hyderabad: "PK",
  peshawar: "PK",
  quetta: "PK",
  sialkot: "PK",
  gujranwala: "PK",
  riyadh: "SA",
  jeddah: "SA",
  dammam: "SA",
  makkah: "SA",
  madinah: "SA",
  doha: "QA",
  muscat: "OM",
  manama: "BH",
  kuwait: "KW",
  mumbai: "IN",
  delhi: "IN",
  bengaluru: "IN",
  london: "GB",
  manchester: "GB",
  "new york": "US",
  toronto: "CA",
  sydney: "AU",
  melbourne: "AU",
  "kuala lumpur": "MY"
};
var COUNTRY_NAME_ALIASES = {
  ae: "AE",
  are: "AE",
  uae: "AE",
  "u.a.e": "AE",
  "u.a.e.": "AE",
  "united arab emirates": "AE",
  emirates: "AE",
  "+971": "AE",
  "971": "AE",
  pk: "PK",
  pak: "PK",
  pakistan: "PK",
  "+92": "PK",
  "92": "PK",
  sa: "SA",
  ksa: "SA",
  "saudi arabia": "SA",
  "+966": "SA",
  in: "IN",
  ind: "IN",
  india: "IN",
  "+91": "IN",
  gb: "GB",
  uk: "GB",
  "united kingdom": "GB",
  "+44": "GB",
  us: "US",
  usa: "US",
  "united states": "US",
  qa: "QA",
  qatar: "QA",
  "+974": "QA",
  om: "OM",
  oman: "OM",
  "+968": "OM",
  bh: "BH",
  bahrain: "BH",
  "+973": "BH",
  kw: "KW",
  kuwait: "KW",
  "+965": "KW"
};
function normalizeCountryIso(input, fallback) {
  const raw = String(input || "").trim();
  if (!raw) return fallback ? normalizeCountryIso(fallback) : "";
  const lower = raw.toLowerCase();
  if (COUNTRY_NAME_ALIASES[lower]) {
    return COUNTRY_NAME_ALIASES[lower];
  }
  const byCode = findCountryByCode(raw.toUpperCase());
  if (byCode) return byCode.code.toUpperCase();
  const byQuery = findCountryByQuery(raw);
  if (byQuery) return byQuery.code.toUpperCase();
  if (raw.startsWith("+") || /^\d{1,4}$/.test(raw)) {
    const digits = raw.replace(/\D/g, "");
    const matchedDial = DIAL_CODE_COUNTRIES.find((d) => d.dialDigits === digits);
    if (matchedDial) return matchedDial.code;
  }
  return fallback ? normalizeCountryIso(fallback) : "";
}
function getCountryDisplayName(input) {
  const iso = normalizeCountryIso(input);
  if (iso) {
    const item = findCountryByCode(iso);
    if (item?.name) return item.name;
  }
  const raw = String(input || "").trim();
  return raw || "Your Country";
}
function getCountryDialCode(input) {
  const iso = normalizeCountryIso(input);
  if (iso) {
    const item = findCountryByCode(iso);
    if (item?.dialCode) return item.dialCode;
  }
  const raw = String(input || "").trim();
  if (raw.startsWith("+")) return raw;
  return "";
}
function getCountryCurrencyCode(input) {
  const iso = normalizeCountryIso(input);
  if (iso) {
    const item = findCountryByCode(iso);
    if (item?.currency) return item.currency;
  }
  return "AED";
}
function isSameCountry(a, b) {
  const isoA = normalizeCountryIso(a);
  const isoB = normalizeCountryIso(b);
  return Boolean(isoA && isoB && isoA === isoB);
}
function detectCountryIsoFromPhone(phone) {
  const raw = String(phone || "").trim();
  if (!raw) return "";
  let digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("00")) {
    digits = digits.slice(2);
  }
  if (raw.startsWith("+") || raw.startsWith("00")) {
    for (const entry of DIAL_CODE_COUNTRIES) {
      if (digits.startsWith(entry.dialDigits)) {
        return entry.code;
      }
    }
  } else {
    for (const entry of DIAL_CODE_COUNTRIES) {
      if (entry.dialDigits.length >= 2 && digits.startsWith(entry.dialDigits)) {
        return entry.code;
      }
    }
  }
  return "";
}
function normalizeCityName(city) {
  return String(city || "").trim().toLowerCase().replace(/\s+/g, " ");
}
function citiesMatch(a, b) {
  const ca = normalizeCityName(a);
  const cb = normalizeCityName(b);
  if (!ca || !cb) return false;
  if (ca === cb) return true;
  if (ca.length >= 4 && cb.includes(ca)) return true;
  if (cb.length >= 4 && ca.includes(cb)) return true;
  return false;
}
function extractCityFromText(text, countryIso) {
  const raw = String(text || "").trim();
  if (!raw) return "";
  const lower = raw.toLowerCase();
  const iso = normalizeCountryIso(countryIso);
  const cities = iso ? getCitiesForCountry(iso) : [];
  for (const city of cities) {
    if (lower.includes(city.name.toLowerCase())) {
      return city.name;
    }
    for (const area of city.areas || []) {
      if (lower.includes(area.name.toLowerCase())) {
        return city.name;
      }
    }
  }
  for (const [cityKey, cityIso] of Object.entries(KNOWN_CITY_TO_COUNTRY_ISO)) {
    if (iso && cityIso !== iso) continue;
    if (lower.includes(cityKey)) {
      return cityKey.replace(/\b\w/g, (ch) => ch.toUpperCase());
    }
  }
  return "";
}
function getNoPartnerAvailableMessage(country) {
  const name = getCountryDisplayName(country);
  return `No Partner Available in ${name} Right Now, Please Try Again`;
}
function normalizePartnerServiceKey(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (s === "smart_drive" || s === "smart-drive") return "drive";
  if (s === "taxi_service" || s === "taxi-service") return "taxi";
  if (s === "home_service" || s === "home-services" || s === "home_services") return "homeservices";
  if (s === "spa_center" || s === "spa-center") return "spa";
  if (s === "delivery_boy" || s === "delivery-boy" || s === "deliveryboy" || s === "rider") return "delivery";
  return s;
}

// server.ts
var PORT = Number(process.env.PORT || 3e3);
var DB_PATH = path.resolve(process.cwd(), "smartdrive.db");
var db = new Database(DB_PATH);
db.pragma("journal_mode = DELETE");
db.pragma("synchronous = NORMAL");
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    role TEXT NOT NULL,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT NOT NULL,
    photo TEXT NOT NULL,
    countryCode TEXT DEFAULT 'ae',
    language TEXT DEFAULT 'en',
    vehicleType TEXT,
    vehicleLabel TEXT,
    plateNumber TEXT,
    platePhoto TEXT,
    emiratesIdFront TEXT,
    emiratesIdBack TEXT,
    licensePhoto TEXT,
    vehicleRegPhoto TEXT,
    vehiclePhoto TEXT,
    approvalStatus TEXT DEFAULT 'approved',
    isOnline INTEGER DEFAULT 1,
    walletBalance REAL DEFAULT 0,
    bonusBalance REAL DEFAULT 0,
    todayEarning REAL DEFAULT 0,
    weekEarning REAL DEFAULT 0,
    completedTrips INTEGER DEFAULT 0,
    tripBonusProgress INTEGER DEFAULT 0,
    cashInHand REAL DEFAULT 0,
    cardTotal REAL DEFAULT 0,
    cashTotal REAL DEFAULT 0,
    walletTotal REAL DEFAULT 0,
    rating REAL DEFAULT 4.9,
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    invoiceNo TEXT NOT NULL,
    customerId TEXT NOT NULL,
    customerName TEXT NOT NULL,
    driverId TEXT NOT NULL,
    driverName TEXT NOT NULL,
    vehicleType TEXT NOT NULL,
    vehicleLabel TEXT NOT NULL,
    plateNumber TEXT NOT NULL,
    pickup TEXT NOT NULL,
    dropoff TEXT NOT NULL,
    pickupLat REAL NOT NULL,
    pickupLng REAL NOT NULL,
    dropoffLat REAL NOT NULL,
    dropoffLng REAL NOT NULL,
    distanceKm REAL NOT NULL,
    durationMins INTEGER NOT NULL,
    baseFare REAL NOT NULL,
    distanceCharge REAL NOT NULL,
    vatAmount REAL NOT NULL,
    totalAmount REAL NOT NULL,
    adminCommissionPct REAL NOT NULL,
    adminCommission REAL NOT NULL,
    driverNet REAL NOT NULL,
    paymentMethod TEXT NOT NULL,
    paymentLabel TEXT NOT NULL,
    status TEXT NOT NULL,
    pickupPhoto TEXT NOT NULL,
    deliveryPhoto TEXT NOT NULL,
    customerSignature TEXT NOT NULL,
    rating INTEGER DEFAULT 5,
    startTime TEXT NOT NULL,
    endTime TEXT NOT NULL,
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS chats (
    id TEXT PRIMARY KEY,
    orderId TEXT NOT NULL,
    senderRole TEXT NOT NULL,
    senderName TEXT NOT NULL,
    msgType TEXT NOT NULL,
    text TEXT NOT NULL,
    mediaData TEXT,
    durationSec INTEGER,
    lat REAL,
    lng REAL,
    address TEXT,
    time TEXT NOT NULL,
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS wallet_transactions (
    id TEXT PRIMARY KEY,
    userId TEXT NOT NULL,
    roleScope TEXT NOT NULL,
    txType TEXT NOT NULL,
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL,
    amountAed REAL NOT NULL,
    amountText TEXT NOT NULL,
    status TEXT NOT NULL,
    bank TEXT,
    iban TEXT,
    orderId TEXT,
    iconName TEXT NOT NULL,
    isPositive INTEGER DEFAULT 0,
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS saved_cards (
    id TEXT PRIMARY KEY,
    bank TEXT NOT NULL,
    type TEXT NOT NULL,
    network TEXT NOT NULL,
    last4 TEXT NOT NULL,
    cardHolder TEXT NOT NULL,
    exp TEXT NOT NULL,
    isDefault INTEGER DEFAULT 0,
    logoBg TEXT NOT NULL,
    logoText TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_settings (
    key TEXT PRIMARY KEY,
    valueJson TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_reset_sessions (
    token TEXT PRIMARY KEY,
    mobile TEXT NOT NULL,
    otpVerified INTEGER DEFAULT 0,
    faceVerified INTEGER DEFAULT 0,
    expiresAt INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_accounts (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    idNumber TEXT NOT NULL,
    mobileNumber TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    passwordHash TEXT NOT NULL,
    pinCode TEXT NOT NULL DEFAULT '12345678',
    photoUrl TEXT,
    role TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'ACTIVE',
    permissionsJson TEXT NOT NULL,
    lastLoginAt TEXT,
    createdAt TEXT NOT NULL
  );
`);
try {
  db.prepare("ALTER TABLE admin_accounts ADD COLUMN photoUrl TEXT").run();
} catch {
}
try {
  db.prepare("ALTER TABLE admin_accounts ADD COLUMN allowedSectionsJson TEXT").run();
} catch {
}
try {
  db.prepare("ALTER TABLE admin_accounts ADD COLUMN designation TEXT").run();
} catch {
}
try {
  db.prepare("ALTER TABLE users ADD COLUMN autoVerified INTEGER DEFAULT 0").run();
} catch {
}
try {
  db.prepare("ALTER TABLE users ADD COLUMN autoVerifyCheckedAt TEXT").run();
} catch {
}
try {
  db.prepare("ALTER TABLE users ADD COLUMN customerDocsJson TEXT").run();
} catch {
}
db.exec(`

  CREATE TABLE IF NOT EXISTS app_notifications (
    id TEXT PRIMARY KEY,
    userId TEXT NOT NULL,
    role TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    kind TEXT NOT NULL,
    whatsappSent INTEGER DEFAULT 0,
    whatsappMessageId TEXT,
    createdAt TEXT NOT NULL,
    readAt TEXT
  );

  CREATE TABLE IF NOT EXISTS refund_requests (
    id TEXT PRIMARY KEY,
    orderId TEXT NOT NULL,
    requesterId TEXT NOT NULL,
    requesterRole TEXT NOT NULL,
    requesterName TEXT NOT NULL,
    requesterPhone TEXT NOT NULL,
    requesterPhoto TEXT NOT NULL,
    amountAed REAL NOT NULL,
    reason TEXT NOT NULL,
    status TEXT NOT NULL,
    refundMethod TEXT,
    bankName TEXT,
    accountNumber TEXT,
    adminNote TEXT,
    whatsappSent INTEGER DEFAULT 0,
    resolvedAt TEXT,
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS global_auto_transactions (
    id TEXT PRIMARY KEY,
    orderId TEXT NOT NULL UNIQUE,
    payerId TEXT NOT NULL,
    payerName TEXT NOT NULL,
    payerPhoto TEXT NOT NULL,
    driverId TEXT NOT NULL,
    driverName TEXT NOT NULL,
    countryCode TEXT NOT NULL,
    countryName TEXT NOT NULL,
    countryFlag TEXT NOT NULL,
    currencyCode TEXT NOT NULL,
    currencySymbol TEXT NOT NULL,
    exchangeRate REAL NOT NULL,
    paymentMethod TEXT NOT NULL,
    totalAed REAL NOT NULL,
    adminCommissionPct REAL NOT NULL,
    adminShareAed REAL NOT NULL,
    driverShareAed REAL NOT NULL,
    localAmount REAL NOT NULL,
    localAdminShare REAL NOT NULL,
    localDriverShare REAL NOT NULL,
    status TEXT NOT NULL,
    settledAt TEXT,
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS vehicles (
    id TEXT PRIMARY KEY,
    sortOrder INTEGER NOT NULL,
    name TEXT NOT NULL,
    shortName TEXT NOT NULL,
    eta TEXT NOT NULL,
    photo TEXT NOT NULL,
    baseFareAed REAL NOT NULL,
    perKmAed REAL NOT NULL,
    commissionPct REAL NOT NULL,
    active INTEGER DEFAULT 1,
    capacity TEXT NOT NULL,
    description TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS udhar_sync_state (
    id TEXT PRIMARY KEY,
    settingsJson TEXT NOT NULL,
    ledgerJson TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS udhar_reminder_log (
    id TEXT PRIMARY KEY,
    udharId TEXT NOT NULL,
    accountType TEXT NOT NULL,
    accountId TEXT NOT NULL,
    recipientName TEXT NOT NULL,
    mobile TEXT NOT NULL,
    serviceId TEXT NOT NULL,
    serviceLabel TEXT NOT NULL,
    countryCode TEXT NOT NULL,
    reminderType TEXT NOT NULL,
    amountText TEXT NOT NULL,
    dueDate TEXT NOT NULL,
    message TEXT NOT NULL,
    appNotificationSent INTEGER DEFAULT 1,
    smsSent INTEGER DEFAULT 0,
    whatsappSent INTEGER DEFAULT 0,
    smsStatus TEXT,
    whatsappStatus TEXT,
    triggerMode TEXT NOT NULL,
    sentAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS payment_proofs (
    id TEXT PRIMARY KEY,
    serviceId TEXT NOT NULL,
    serviceLabel TEXT NOT NULL,
    customerName TEXT NOT NULL,
    customerPhone TEXT,
    countryCode TEXT NOT NULL,
    currencyCode TEXT NOT NULL,
    amount REAL NOT NULL,
    paymentMethod TEXT NOT NULL,
    orderId TEXT,
    referenceNote TEXT,
    photoDataUrl TEXT NOT NULL,
    captureSource TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Pending Review',
    adminNote TEXT,
    createdAt TEXT NOT NULL,
    createdAtIso TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS service_visibility_state (
    id TEXT PRIMARY KEY,
    enabledFlagsJson TEXT NOT NULL,
    countryOverridesJson TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS taxi_fleet_rates_state (
    id TEXT PRIMARY KEY,
    configJson TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS app_splash_config (
    id TEXT PRIMARY KEY,
    imageUrl TEXT NOT NULL,
    durationSeconds INTEGER NOT NULL DEFAULT 2,
    updatedAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS service_orders (
    id TEXT PRIMARY KEY,
    serviceId TEXT NOT NULL,
    rawServiceId TEXT,
    partnerId TEXT,
    partnerName TEXT,
    customerName TEXT NOT NULL,
    countryCode TEXT NOT NULL,
    bookingStatus TEXT NOT NULL,
    flowStageIndex INTEGER DEFAULT 0,
    recordJson TEXT NOT NULL,
    metaJson TEXT,
    createdAtIso TEXT NOT NULL,
    updatedAtIso TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS partner_auth_credentials (
    userId TEXT PRIMARY KEY,
    passwordHash TEXT NOT NULL,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS customer_auth_credentials (
    userId TEXT PRIMARY KEY,
    passwordHash TEXT NOT NULL,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS partner_registrations (
    id TEXT PRIMARY KEY,
    serviceId TEXT NOT NULL,
    originalServiceId TEXT,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT,
    countryCode TEXT NOT NULL,
    city TEXT,
    area TEXT,
    photoUrl TEXT,
    approvalStatus TEXT NOT NULL DEFAULT 'pending',
    rejectReason TEXT,
    moreDocsRequestNote TEXT,
    recordJson TEXT NOT NULL,
    createdAtIso TEXT NOT NULL,
    updatedAtIso TEXT NOT NULL
  );`);
try {
  db.prepare("ALTER TABLE partner_registrations ADD COLUMN autoVerified INTEGER DEFAULT 0").run();
} catch {
}
try {
  db.prepare("ALTER TABLE partner_registrations ADD COLUMN autoVerifyCheckedAt TEXT").run();
} catch {
}
try {
  db.prepare("ALTER TABLE app_splash_config ADD COLUMN durationSeconds INTEGER NOT NULL DEFAULT 2").run();
} catch {
}
try {
  db.prepare("ALTER TABLE users ADD COLUMN whatsappNumber TEXT").run();
} catch {
}
try {
  db.prepare("ALTER TABLE partner_registrations ADD COLUMN whatsappNumber TEXT").run();
} catch {
}
db.exec(`

  CREATE TABLE IF NOT EXISTS partner_documents (
    partnerId TEXT NOT NULL,
    docKey TEXT NOT NULL,
    documentName TEXT NOT NULL,
    label TEXT NOT NULL,
    serviceId TEXT NOT NULL,
    storagePath TEXT NOT NULL,
    downloadUrl TEXT NOT NULL,
    firebaseLinked INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending',
    rejectReason TEXT,
    reviewedAtIso TEXT,
    updatedAtIso TEXT NOT NULL,
    PRIMARY KEY (partnerId, docKey)
  );

  CREATE TABLE IF NOT EXISTS customer_documents (
    userId TEXT NOT NULL,
    docKey TEXT NOT NULL,
    documentName TEXT NOT NULL,
    label TEXT NOT NULL,
    serviceId TEXT NOT NULL DEFAULT 'customer',
    storagePath TEXT NOT NULL,
    downloadUrl TEXT NOT NULL,
    firebaseLinked INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending',
    rejectReason TEXT,
    reviewedAtIso TEXT,
    updatedAtIso TEXT NOT NULL,
    PRIMARY KEY (userId, docKey)
  );

  CREATE TABLE IF NOT EXISTS partner_withdrawals (
    id TEXT PRIMARY KEY,
    serviceId TEXT NOT NULL,
    rawServiceId TEXT,
    partnerId TEXT,
    partnerName TEXT NOT NULL,
    countryCode TEXT NOT NULL,
    amount REAL NOT NULL,
    status TEXT NOT NULL,
    recordJson TEXT NOT NULL,
    createdAtIso TEXT NOT NULL,
    updatedAtIso TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS partner_portal_items (
    id TEXT PRIMARY KEY,
    serviceId TEXT NOT NULL,
    recordJson TEXT NOT NULL,
    updatedAtIso TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS partner_portal_spa_slots (
    id TEXT PRIMARY KEY,
    date TEXT NOT NULL,
    time TEXT NOT NULL,
    status TEXT NOT NULL,
    customerName TEXT,
    updatedAtIso TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS partner_portal_kv (
    key TEXT PRIMARY KEY,
    valueJson TEXT NOT NULL,
    updatedAtIso TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS delivery_riders (
    id TEXT PRIMARY KEY,
    riderUid TEXT,
    name TEXT NOT NULL,
    countryCode TEXT NOT NULL,
    city TEXT,
    isOnline INTEGER DEFAULT 0,
    approvalStatus TEXT DEFAULT 'approved',
    isAutoBlocked INTEGER DEFAULT 0,
    lat REAL,
    lng REAL,
    recordJson TEXT NOT NULL,
    updatedAtIso TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS delivery_dispatch_orders (
    id TEXT PRIMARY KEY,
    sourceServiceId TEXT NOT NULL,
    countryCode TEXT NOT NULL,
    assignedRiderId TEXT,
    assignedRiderUid TEXT,
    stage TEXT NOT NULL,
    batchId TEXT,
    recordJson TEXT NOT NULL,
    createdAtIso TEXT NOT NULL,
    updatedAtIso TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS delivery_batches (
    id TEXT PRIMARY KEY,
    riderId TEXT NOT NULL,
    riderUid TEXT,
    countryCode TEXT NOT NULL,
    status TEXT NOT NULL,
    recordJson TEXT NOT NULL,
    updatedAtIso TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS delivery_settings_kv (
    key TEXT PRIMARY KEY,
    valueJson TEXT NOT NULL,
    updatedAtIso TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS order_group_chats (
    orderId TEXT PRIMARY KEY,
    serviceId TEXT NOT NULL,
    customerName TEXT NOT NULL,
    customerPhone TEXT,
    customerPhoto TEXT,
    partnerId TEXT,
    partnerName TEXT,
    riderId TEXT,
    riderName TEXT,
    riderMobile TEXT,
    orderSummary TEXT,
    orderStatus TEXT,
    countryCode TEXT DEFAULT 'AE',
    createdAtIso TEXT NOT NULL,
    updatedAtIso TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS order_group_chat_messages (
    id TEXT PRIMARY KEY,
    orderId TEXT NOT NULL,
    senderRole TEXT NOT NULL,
    senderId TEXT,
    senderName TEXT NOT NULL,
    msgType TEXT NOT NULL,
    text TEXT NOT NULL,
    mediaData TEXT,
    durationSec INTEGER,
    lat REAL,
    lng REAL,
    address TEXT,
    time TEXT NOT NULL,
    createdAtIso TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS referral_events (
    id TEXT PRIMARY KEY,
    action TEXT NOT NULL,
    senderId TEXT,
    senderRole TEXT NOT NULL,
    senderName TEXT NOT NULL,
    senderPhone TEXT,
    senderEmail TEXT,
    senderCountryCode TEXT,
    senderReferralCode TEXT NOT NULL,
    referralLink TEXT,
    channel TEXT NOT NULL,
    joinerId TEXT,
    joinerRole TEXT,
    joinerName TEXT,
    joinerPhone TEXT,
    joinerEmail TEXT,
    joinerCountryCode TEXT,
    senderRewardAmount REAL DEFAULT 0,
    joinerRewardAmount REAL DEFAULT 0,
    currencyCode TEXT,
    status TEXT NOT NULL,
    createdAtIso TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS push_vapid_keys (
    id TEXT PRIMARY KEY,
    publicKey TEXT NOT NULL,
    privateKey TEXT NOT NULL,
    createdAtIso TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS push_subscriptions (
    endpoint TEXT PRIMARY KEY,
    partnerId TEXT,
    partnerAliasesJson TEXT,
    partnerUid TEXT,
    serviceId TEXT,
    countryCode TEXT DEFAULT 'AE',
    vehicleType TEXT,
    city TEXT,
    lat REAL,
    lng REAL,
    isOnline INTEGER DEFAULT 1,
    approvalStatus TEXT DEFAULT 'approved',
    soundEnabled INTEGER DEFAULT 1,
    subscriptionJson TEXT NOT NULL,
    userAgent TEXT,
    updatedAtIso TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS partner_settlement_48h_state (
    id TEXT PRIMARY KEY,
    policyJson TEXT NOT NULL,
    controlsJson TEXT NOT NULL,
    updatedAtIso TEXT NOT NULL
  );
`);
var SUPER_ADMIN_DEFAULT_MOBILE = "0588070355";
var SUPER_ADMIN_DEFAULT_PIN = "1234";
var userColumns = db.prepare("PRAGMA table_info(users)").all();
if (!userColumns.some((c) => c.name === "platePhoto")) {
  db.exec("ALTER TABLE users ADD COLUMN platePhoto TEXT");
}
if (!userColumns.some((c) => c.name === "city")) {
  db.exec("ALTER TABLE users ADD COLUMN city TEXT DEFAULT ''");
}
if (!userColumns.some((c) => c.name === "rejectionReason")) {
  db.exec("ALTER TABLE users ADD COLUMN rejectionReason TEXT");
}
if (!userColumns.some((c) => c.name === "rejectedAt")) {
  db.exec("ALTER TABLE users ADD COLUMN rejectedAt TEXT");
}
if (!userColumns.some((c) => c.name === "currentLat")) {
  db.exec("ALTER TABLE users ADD COLUMN currentLat REAL");
}
if (!userColumns.some((c) => c.name === "currentLng")) {
  db.exec("ALTER TABLE users ADD COLUMN currentLng REAL");
}
if (!userColumns.some((c) => c.name === "referralCode")) {
  db.exec("ALTER TABLE users ADD COLUMN referralCode TEXT");
}
if (!userColumns.some((c) => c.name === "referredBy")) {
  db.exec("ALTER TABLE users ADD COLUMN referredBy TEXT");
}
if (!userColumns.some((c) => c.name === "referralCount")) {
  db.exec("ALTER TABLE users ADD COLUMN referralCount INTEGER DEFAULT 0");
}
if (!userColumns.some((c) => c.name === "referralBonusAed")) {
  db.exec("ALTER TABLE users ADD COLUMN referralBonusAed REAL DEFAULT 0");
}
if (!userColumns.some((c) => c.name === "approvedAt")) {
  db.exec("ALTER TABLE users ADD COLUMN approvedAt TEXT");
}
if (!userColumns.some((c) => c.name === "featuredUntil")) {
  db.exec("ALTER TABLE users ADD COLUMN featuredUntil TEXT");
}
if (!userColumns.some((c) => c.name === "companyDue")) {
  db.exec("ALTER TABLE users ADD COLUMN companyDue REAL DEFAULT 0");
}
if (!userColumns.some((c) => c.name === "totalCompanyDeducted")) {
  db.exec("ALTER TABLE users ADD COLUMN totalCompanyDeducted REAL DEFAULT 0");
}
db.prepare("UPDATE users SET city = 'Dubai' WHERE id = 'u_cust_tariq' AND (city IS NULL OR city = '')").run();
db.prepare("UPDATE users SET city = 'Abu Dhabi' WHERE id = 'u_drv_rashid' AND (city IS NULL OR city = '')").run();
db.prepare("UPDATE users SET city = 'Sharjah' WHERE id = 'u_drv_zubair' AND (city IS NULL OR city = '')").run();
db.prepare("UPDATE users SET currentLat = 25.2048, currentLng = 55.2708 WHERE id = 'u_cust_tariq' AND (currentLat IS NULL OR currentLng IS NULL)").run();
db.prepare("UPDATE users SET currentLat = 24.4539, currentLng = 54.3773 WHERE id = 'u_drv_rashid' AND (currentLat IS NULL OR currentLng IS NULL)").run();
db.prepare("UPDATE users SET currentLat = 25.3463, currentLng = 55.4209 WHERE id = 'u_drv_zubair' AND (currentLat IS NULL OR currentLng IS NULL)").run();
function generateReferralCodeForUser(userId, name) {
  const cleanName = String(name || "USER").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6) || "USER";
  const hash = crypto.createHash("sha256").update(String(userId)).digest("hex").slice(0, 4).toUpperCase();
  return `SD-${cleanName}-${hash}`;
}
function ensureAllUsersHaveReferralCodes() {
  const allUsers = db.prepare("SELECT id, name, referralCode FROM users").all();
  const usedCodes = new Set(
    allUsers.map((u) => String(u.referralCode || "").trim().toUpperCase()).filter(Boolean)
  );
  const updateStmt = db.prepare("UPDATE users SET referralCode = ? WHERE id = ?");
  for (const u of allUsers) {
    if (!String(u.referralCode || "").trim()) {
      let candidate = generateReferralCodeForUser(u.id, u.name);
      let suffix = 1;
      while (usedCodes.has(candidate.toUpperCase())) {
        candidate = `${generateReferralCodeForUser(u.id, u.name)}${suffix}`;
        suffix += 1;
      }
      usedCodes.add(candidate.toUpperCase());
      updateStmt.run(candidate, u.id);
    }
  }
}
ensureAllUsersHaveReferralCodes();
var orderColumns = db.prepare("PRAGMA table_info(orders)").all();
if (!orderColumns.some((c) => c.name === "vatPct")) {
  db.exec("ALTER TABLE orders ADD COLUMN vatPct REAL DEFAULT 5");
}
if (!orderColumns.some((c) => c.name === "encodedPolyline")) {
  db.exec("ALTER TABLE orders ADD COLUMN encodedPolyline TEXT");
}
if (!orderColumns.some((c) => c.name === "regionCode")) {
  db.exec("ALTER TABLE orders ADD COLUMN regionCode TEXT DEFAULT 'ae'");
}
if (!orderColumns.some((c) => c.name === "autoSettled")) {
  db.exec("ALTER TABLE orders ADD COLUMN autoSettled INTEGER DEFAULT 0");
}
if (!orderColumns.some((c) => c.name === "searchRadiusKm")) {
  db.exec("ALTER TABLE orders ADD COLUMN searchRadiusKm REAL DEFAULT 20");
}
if (!orderColumns.some((c) => c.name === "matchedRadiusKm")) {
  db.exec("ALTER TABLE orders ADD COLUMN matchedRadiusKm REAL DEFAULT 20");
}
if (!orderColumns.some((c) => c.name === "driverDistanceKm")) {
  db.exec("ALTER TABLE orders ADD COLUMN driverDistanceKm REAL");
}
if (!orderColumns.some((c) => c.name === "rejectedDriverIds")) {
  db.exec("ALTER TABLE orders ADD COLUMN rejectedDriverIds TEXT DEFAULT '[]'");
}
if (!orderColumns.some((c) => c.name === "customerPhoto")) {
  db.exec("ALTER TABLE orders ADD COLUMN customerPhoto TEXT");
}
if (!orderColumns.some((c) => c.name === "reviewText")) {
  db.exec("ALTER TABLE orders ADD COLUMN reviewText TEXT");
}
if (!orderColumns.some((c) => c.name === "ratedAtIso")) {
  db.exec("ALTER TABLE orders ADD COLUMN ratedAtIso TEXT");
}
if (!orderColumns.some((c) => c.name === "lastDispatchedAt")) {
  db.exec("ALTER TABLE orders ADD COLUMN lastDispatchedAt TEXT");
}
var cardColumns = db.prepare("PRAGMA table_info(saved_cards)").all();
if (!cardColumns.some((c) => c.name === "accountNumber")) {
  db.exec("ALTER TABLE saved_cards ADD COLUMN accountNumber TEXT");
}
if (!cardColumns.some((c) => c.name === "countryCode")) {
  db.exec("ALTER TABLE saved_cards ADD COLUMN countryCode TEXT");
}
if (!cardColumns.some((c) => c.name === "ownerUserId")) {
  db.exec("ALTER TABLE saved_cards ADD COLUMN ownerUserId TEXT");
}
if (!cardColumns.some((c) => c.name === "ownerRole")) {
  db.exec("ALTER TABLE saved_cards ADD COLUMN ownerRole TEXT");
}
var walletTxColumns = db.prepare("PRAGMA table_info(wallet_transactions)").all();
if (!walletTxColumns.some((c) => c.name === "fromCountryCode")) {
  db.exec("ALTER TABLE wallet_transactions ADD COLUMN fromCountryCode TEXT");
}
if (!walletTxColumns.some((c) => c.name === "toCountryCode")) {
  db.exec("ALTER TABLE wallet_transactions ADD COLUMN toCountryCode TEXT");
}
function makeSignatureSvgDataUrl(label) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="90" viewBox="0 0 320 90"><rect width="320" height="90" fill="#ffffff"/><path d="M24 62 Q 52 18, 84 52 T 152 38 T 218 55 T 288 34" fill="none" stroke="#0F1E36" stroke-width="3.2" stroke-linecap="round"/><text x="24" y="80" font-family="sans-serif" font-size="10" fill="#64748b">${label}</text></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}
function seedDatabaseIfEmpty() {
  const userCount = db.prepare("SELECT COUNT(*) as c FROM users").get().c;
  if (userCount === 0) {
    const insertUser = db.prepare(`
      INSERT INTO users (
        id, role, name, phone, email, photo, countryCode, city, language,
        vehicleType, vehicleLabel, plateNumber, emiratesIdFront, emiratesIdBack,
        licensePhoto, vehicleRegPhoto, vehiclePhoto, approvalStatus, isOnline,
        walletBalance, bonusBalance, todayEarning, weekEarning, completedTrips,
        tripBonusProgress, cashInHand, cardTotal, cashTotal, walletTotal, rating, createdAt
      ) VALUES (
        @id, @role, @name, @phone, @email, @photo, @countryCode, @city, @language,
        @vehicleType, @vehicleLabel, @plateNumber, @emiratesIdFront, @emiratesIdBack,
        @licensePhoto, @vehicleRegPhoto, @vehiclePhoto, @approvalStatus, @isOnline,
        @walletBalance, @bonusBalance, @todayEarning, @weekEarning, @completedTrips,
        @tripBonusProgress, @cashInHand, @cardTotal, @cashTotal, @walletTotal, @rating, @createdAt
      )
    `);
    insertUser.run({
      id: "u_cust_tariq",
      role: "customer",
      name: "Tariq Mansoori",
      phone: "+971 50 1234567",
      email: "tariq.mansoori@smartdrive.ae",
      photo: IMAGES.customerAvatar,
      countryCode: "ae",
      city: "Dubai",
      language: "en",
      vehicleType: null,
      vehicleLabel: null,
      plateNumber: null,
      emiratesIdFront: null,
      emiratesIdBack: null,
      licensePhoto: null,
      vehicleRegPhoto: null,
      vehiclePhoto: null,
      approvalStatus: "approved",
      isOnline: 1,
      walletBalance: 5e3,
      bonusBalance: 100,
      todayEarning: 0,
      weekEarning: 0,
      completedTrips: 52,
      tripBonusProgress: 0,
      cashInHand: 0,
      cardTotal: 0,
      cashTotal: 0,
      walletTotal: 0,
      rating: 4.95,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    });
    insertUser.run({
      id: "u_drv_rashid",
      role: "driver",
      name: "Rashid Khan",
      phone: "+971 50 892 4110",
      email: "rashid.khan@smartdrive.ae",
      photo: IMAGES.driverAvatar,
      countryCode: "ae",
      city: "Abu Dhabi",
      language: "en",
      vehicleType: "pickup1ton",
      vehicleLabel: "Pickup 1 Ton",
      plateNumber: "48210 AD",
      emiratesIdFront: "verified",
      emiratesIdBack: "verified",
      licensePhoto: "verified",
      vehicleRegPhoto: "verified",
      vehiclePhoto: IMAGES.pickup1Ton,
      approvalStatus: "approved",
      isOnline: 1,
      walletBalance: 5e3,
      bonusBalance: 50,
      todayEarning: 246,
      weekEarning: 1680,
      completedTrips: 18,
      tripBonusProgress: 5,
      cashInHand: 120,
      cardTotal: 2450,
      cashTotal: 420,
      walletTotal: 890,
      rating: 4.9,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    });
    insertUser.run({
      id: "u_drv_zubair",
      role: "driver",
      name: "Zubair Qasim",
      phone: "+971 50 123 4567",
      email: "zubair.qasim@smartdrive.ae",
      photo: IMAGES.driverAvatar,
      countryCode: "ae",
      city: "Sharjah",
      language: "en",
      vehicleType: "pickup1ton",
      vehicleLabel: "Pickup 1 Ton (Toyota Hilux)",
      plateNumber: "68210 SHJ",
      emiratesIdFront: "attached",
      emiratesIdBack: "attached",
      licensePhoto: "attached",
      vehicleRegPhoto: "attached",
      vehiclePhoto: IMAGES.pickup1Ton,
      approvalStatus: "pending",
      isOnline: 0,
      walletBalance: 0,
      bonusBalance: 50,
      todayEarning: 0,
      weekEarning: 0,
      completedTrips: 0,
      tripBonusProgress: 0,
      cashInHand: 0,
      cardTotal: 0,
      cashTotal: 0,
      walletTotal: 0,
      rating: 5,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    });
  }
  ensureAllUsersHaveReferralCodes();
  const orderCount = db.prepare("SELECT COUNT(*) as c FROM orders").get().c;
  if (orderCount === 0) {
    const insertOrder = db.prepare(`
      INSERT INTO orders (
        id, invoiceNo, customerId, customerName, driverId, driverName,
        vehicleType, vehicleLabel, plateNumber, pickup, dropoff,
        pickupLat, pickupLng, dropoffLat, dropoffLng, distanceKm, durationMins,
        baseFare, distanceCharge, vatAmount, totalAmount, adminCommissionPct,
        adminCommission, driverNet, paymentMethod, paymentLabel, status,
        pickupPhoto, deliveryPhoto, customerSignature, rating, startTime, endTime, createdAt
      ) VALUES (
        @id, @invoiceNo, @customerId, @customerName, @driverId, @driverName,
        @vehicleType, @vehicleLabel, @plateNumber, @pickup, @dropoff,
        @pickupLat, @pickupLng, @dropoffLat, @dropoffLng, @distanceKm, @durationMins,
        @baseFare, @distanceCharge, @vatAmount, @totalAmount, @adminCommissionPct,
        @adminCommission, @driverNet, @paymentMethod, @paymentLabel, @status,
        @pickupPhoto, @deliveryPhoto, @customerSignature, @rating, @startTime, @endTime, @createdAt
      )
    `);
    insertOrder.run({
      id: "SD-984210",
      invoiceNo: "INV-SD-984210",
      customerId: "u_cust_tariq",
      customerName: "Tariq Mansoori",
      driverId: "u_drv_rashid",
      driverName: "Rashid Khan",
      vehicleType: "pickup1ton",
      vehicleLabel: "Pickup 1 Ton",
      plateNumber: "Dubai - D 84820",
      pickup: "Warehouse 12, Al Quoz Industrial 3, Dubai, UAE",
      dropoff: "Villa 42, Mussafah Shabiya 10, Abu Dhabi, UAE",
      pickupLat: 25.1342,
      pickupLng: 55.2289,
      dropoffLat: 24.3519,
      dropoffLng: 54.5131,
      distanceKm: 135,
      durationMins: 85,
      baseFare: 30,
      distanceCharge: 243,
      vatAmount: 13.65,
      totalAmount: 286.65,
      adminCommissionPct: 18,
      adminCommission: 51.6,
      driverNet: 235.05,
      paymentMethod: "card",
      paymentLabel: "Card Payment (Emirates NBD \u2022\u2022\u2022\u2022 4820)",
      status: "completed",
      pickupPhoto: IMAGES.pickup1Ton,
      deliveryPhoto: IMAGES.car,
      customerSignature: makeSignatureSvgDataUrl("Signed: Tariq Mansoori"),
      rating: 5,
      startTime: "10:15 AM",
      endTime: "11:40 AM",
      createdAt: new Date(Date.now() - 3600 * 1e3).toISOString()
    });
    insertOrder.run({
      id: "SD-984180",
      invoiceNo: "INV-SD-984180",
      customerId: "u_cust_tariq",
      customerName: "Tariq Mansoori",
      driverId: "u_drv_rashid",
      driverName: "Rashid Khan",
      vehicleType: "bike",
      vehicleLabel: "Bike",
      plateNumber: "Dubai - M 19204",
      pickup: "Al Rigga, Deira, Dubai, UAE",
      dropoff: "Al Fahidi, Bur Dubai, UAE",
      pickupLat: 25.2712,
      pickupLng: 55.3292,
      dropoffLat: 25.2528,
      dropoffLng: 55.2974,
      distanceKm: 12,
      durationMins: 18,
      baseFare: 10,
      distanceCharge: 9.6,
      vatAmount: 0.98,
      totalAmount: 20.58,
      adminCommissionPct: 18,
      adminCommission: 3.7,
      driverNet: 16.88,
      paymentMethod: "cash",
      paymentLabel: "Cash Payment \u2014 Pay Cash to Driver",
      status: "completed",
      pickupPhoto: IMAGES.bike,
      deliveryPhoto: IMAGES.bike,
      customerSignature: makeSignatureSvgDataUrl("Signed: Tariq Mansoori"),
      rating: 5,
      startTime: "08:30 AM",
      endTime: "08:48 AM",
      createdAt: new Date(Date.now() - 86400 * 1e3).toISOString()
    });
  }
  const hasExtendedOrders = db.prepare("SELECT id FROM orders WHERE id = 'SD-984205'").get();
  if (!hasExtendedOrders) {
    const custRow = db.prepare("SELECT name, photo FROM users WHERE id = 'u_cust_tariq'").get();
    const custName = custRow?.name || "Tariq Mansoori";
    const insertIgnoreOrder = db.prepare(`
      INSERT OR IGNORE INTO orders (
        id, invoiceNo, customerId, customerName, customerPhoto, driverId, driverName,
        vehicleType, vehicleLabel, plateNumber, pickup, dropoff,
        pickupLat, pickupLng, dropoffLat, dropoffLng, distanceKm, durationMins,
        baseFare, distanceCharge, vatAmount, totalAmount, adminCommissionPct,
        adminCommission, driverNet, paymentMethod, paymentLabel, status,
        pickupPhoto, deliveryPhoto, customerSignature, rating, startTime, endTime, createdAt
      ) VALUES (
        @id, @invoiceNo, @customerId, @customerName, @customerPhoto, @driverId, @driverName,
        @vehicleType, @vehicleLabel, @plateNumber, @pickup, @dropoff,
        @pickupLat, @pickupLng, @dropoffLat, @dropoffLng, @distanceKm, @durationMins,
        @baseFare, @distanceCharge, @vatAmount, @totalAmount, @adminCommissionPct,
        @adminCommission, @driverNet, @paymentMethod, @paymentLabel, @status,
        @pickupPhoto, @deliveryPhoto, @customerSignature, @rating, @startTime, @endTime, @createdAt
      )
    `);
    const extendedSeedOrders = [
      {
        id: "SD-984214",
        invoiceNo: "INV-SD-984214",
        customerId: "u_cust_tariq",
        customerName: custName,
        customerPhoto: custRow?.photo || IMAGES.customerAvatar,
        driverId: "u_drv_zubair",
        driverName: "Zubair Al Balushi",
        vehicleType: "car",
        vehicleLabel: "Car / Sedan",
        plateNumber: "Sharjah - 3 50219",
        pickup: "Al Rashidiya 1, Ajman, UAE",
        dropoff: "Dubai International Airport (DXB), Dubai, UAE",
        pickupLat: 25.3948,
        pickupLng: 55.4428,
        dropoffLat: 25.2532,
        dropoffLng: 55.3657,
        distanceKm: 28,
        durationMins: 32,
        baseFare: 15,
        distanceCharge: 33.6,
        vatAmount: 2.43,
        totalAmount: 51.03,
        adminCommissionPct: 18,
        adminCommission: 9.19,
        driverNet: 41.84,
        paymentMethod: "card",
        paymentLabel: "Card Payment (Emirates NBD \u2022\u2022\u2022\u2022 4820)",
        status: "accepted",
        pickupPhoto: IMAGES.car,
        deliveryPhoto: IMAGES.car,
        customerSignature: "",
        rating: 5,
        startTime: "09:45 AM",
        endTime: "10:17 AM",
        createdAt: new Date(Date.now() - 2 * 3600 * 1e3).toISOString()
      },
      {
        id: "SD-984208",
        invoiceNo: "INV-SD-984208",
        customerId: "u_cust_tariq",
        customerName: custName,
        customerPhoto: custRow?.photo || IMAGES.customerAvatar,
        driverId: "u_drv_rashid",
        driverName: "Rashid Khan",
        vehicleType: "pickup1ton",
        vehicleLabel: "Pickup 1 Ton",
        plateNumber: "Dubai - D 84820",
        pickup: "Ras Al Khor Industrial Area 2, Dubai, UAE",
        dropoff: "Al Barsha, Dubai, UAE",
        pickupLat: 25.1778,
        pickupLng: 55.3524,
        dropoffLat: 25.1181,
        dropoffLng: 55.2006,
        distanceKm: 24,
        durationMins: 28,
        baseFare: 30,
        distanceCharge: 43.2,
        vatAmount: 3.66,
        totalAmount: 76.86,
        adminCommissionPct: 18,
        adminCommission: 13.83,
        driverNet: 63.03,
        paymentMethod: "wallet",
        paymentLabel: "Smart Choice Wallet",
        status: "pending",
        pickupPhoto: IMAGES.pickup1Ton,
        deliveryPhoto: IMAGES.pickup1Ton,
        customerSignature: "",
        rating: 5,
        startTime: "11:10 AM",
        endTime: "11:38 AM",
        createdAt: new Date(Date.now() - 30 * 60 * 1e3).toISOString()
      },
      {
        id: "SD-984205",
        invoiceNo: "INV-SD-984205",
        customerId: "u_cust_tariq",
        customerName: custName,
        customerPhoto: custRow?.photo || IMAGES.customerAvatar,
        driverId: "u_drv_zubair",
        driverName: "Zubair Al Balushi",
        vehicleType: "pickup3ton",
        vehicleLabel: "Pickup 3 Ton",
        plateNumber: "Sharjah - 3 50219",
        pickup: "Al Majaz, Sharjah, UAE",
        dropoff: "Jebel Ali Free Zone, Dubai, UAE",
        pickupLat: 25.3463,
        pickupLng: 55.4209,
        dropoffLat: 24.9857,
        dropoffLng: 55.0273,
        distanceKm: 64,
        durationMins: 58,
        baseFare: 55,
        distanceCharge: 160,
        vatAmount: 10.75,
        totalAmount: 225.75,
        adminCommissionPct: 18,
        adminCommission: 40.64,
        driverNet: 185.11,
        paymentMethod: "company_bank",
        paymentLabel: "Company Bank Transfer (Emirates NBD)",
        status: "completed",
        pickupPhoto: IMAGES.pickup3Ton,
        deliveryPhoto: IMAGES.pickup3Ton,
        customerSignature: makeSignatureSvgDataUrl(`Signed: ${custName}`),
        rating: 5,
        startTime: "02:15 PM",
        endTime: "03:13 PM",
        createdAt: new Date(Date.now() - 3 * 86400 * 1e3).toISOString()
      },
      {
        id: "SD-984198",
        invoiceNo: "INV-SD-984198",
        customerId: "u_cust_tariq",
        customerName: custName,
        customerPhoto: custRow?.photo || IMAGES.customerAvatar,
        driverId: "u_drv_rashid",
        driverName: "Rashid Khan",
        vehicleType: "car",
        vehicleLabel: "Car / Sedan",
        plateNumber: "Dubai - D 84820",
        pickup: "Downtown Dubai, UAE",
        dropoff: "Dubai Marina, UAE",
        pickupLat: 25.1972,
        pickupLng: 55.2744,
        dropoffLat: 25.0805,
        dropoffLng: 55.1403,
        distanceKm: 22,
        durationMins: 26,
        baseFare: 15,
        distanceCharge: 26.4,
        vatAmount: 2.07,
        totalAmount: 43.47,
        adminCommissionPct: 18,
        adminCommission: 7.82,
        driverNet: 35.65,
        paymentMethod: "cash",
        paymentLabel: "Cash Payment \u2014 Pay Cash to Driver",
        status: "completed",
        pickupPhoto: IMAGES.car,
        deliveryPhoto: IMAGES.car,
        customerSignature: makeSignatureSvgDataUrl(`Signed: ${custName}`),
        rating: 5,
        startTime: "04:00 PM",
        endTime: "04:26 PM",
        createdAt: new Date(Date.now() - 10 * 86400 * 1e3).toISOString()
      },
      {
        id: "SD-984162",
        invoiceNo: "INV-SD-984162",
        customerId: "u_cust_tariq",
        customerName: custName,
        customerPhoto: custRow?.photo || IMAGES.customerAvatar,
        driverId: "u_drv_zubair",
        driverName: "Zubair Al Balushi",
        vehicleType: "bike",
        vehicleLabel: "Bike",
        plateNumber: "Sharjah - 3 50219",
        pickup: "Al Karama, Dubai, UAE",
        dropoff: "International City, Dubai, UAE",
        pickupLat: 25.2435,
        pickupLng: 55.3036,
        dropoffLat: 25.1636,
        dropoffLng: 55.4117,
        distanceKm: 19,
        durationMins: 22,
        baseFare: 10,
        distanceCharge: 15.2,
        vatAmount: 1.26,
        totalAmount: 26.46,
        adminCommissionPct: 18,
        adminCommission: 4.76,
        driverNet: 21.7,
        paymentMethod: "card",
        paymentLabel: "Card Payment (Emirates NBD \u2022\u2022\u2022\u2022 4820)",
        status: "completed",
        pickupPhoto: IMAGES.bike,
        deliveryPhoto: IMAGES.bike,
        customerSignature: makeSignatureSvgDataUrl(`Signed: ${custName}`),
        rating: 5,
        startTime: "01:05 PM",
        endTime: "01:27 PM",
        createdAt: new Date(Date.now() - 18 * 86400 * 1e3).toISOString()
      }
    ];
    for (const o of extendedSeedOrders) {
      insertIgnoreOrder.run(o);
    }
  }
  const chatCount = db.prepare("SELECT COUNT(*) as c FROM chats").get().c;
  if (chatCount === 0) {
    const insertChat = db.prepare(`
      INSERT INTO chats (id, orderId, senderRole, senderName, msgType, text, mediaData, durationSec, lat, lng, address, time, createdAt)
      VALUES (@id, @orderId, @senderRole, @senderName, @msgType, @text, @mediaData, @durationSec, @lat, @lng, @address, @time, @createdAt)
    `);
    insertChat.run({
      id: "c1",
      orderId: "SD-984210",
      senderRole: "driver",
      senderName: "Rashid Khan",
      msgType: "text",
      text: "Assalam o alaikum brother Tariq! Loaded items at Warehouse 12 Al Quoz. On E11 Highway now.",
      mediaData: null,
      durationSec: null,
      lat: null,
      lng: null,
      address: null,
      time: "10:20 AM",
      createdAt: new Date(Date.now() - 3e5).toISOString()
    });
    insertChat.run({
      id: "c2",
      orderId: "SD-984210",
      senderRole: "customer",
      senderName: "Tariq Mansoori",
      msgType: "text",
      text: "Walaikum assalam brother Rashid. Please inform me when you reach Mussafah Shabiya 10 gate.",
      mediaData: null,
      durationSec: null,
      lat: null,
      lng: null,
      address: null,
      time: "10:22 AM",
      createdAt: new Date(Date.now() - 24e4).toISOString()
    });
    insertChat.run({
      id: "c3",
      orderId: "SD-984210",
      senderRole: "driver",
      senderName: "Rashid Khan",
      msgType: "location",
      text: "Live GPS Pin: E11 Sheikh Zayed Road towards Mussafah Shabiya 10.",
      mediaData: null,
      durationSec: null,
      lat: 24.4539,
      lng: 54.3773,
      address: "E11 Corridor near Mussafah Exit, Abu Dhabi",
      time: "11:15 AM",
      createdAt: new Date(Date.now() - 12e4).toISOString()
    });
  }
  const insertIgnoreChat = db.prepare(`
    INSERT OR IGNORE INTO chats (id, orderId, senderRole, senderName, msgType, text, mediaData, durationSec, lat, lng, address, time, createdAt)
    VALUES (@id, @orderId, @senderRole, @senderName, @msgType, @text, @mediaData, @durationSec, @lat, @lng, @address, @time, @createdAt)
  `);
  insertIgnoreChat.run({
    id: "c_support_1",
    orderId: "SUPPORT",
    senderRole: "admin",
    senderName: "Company Support",
    msgType: "text",
    text: "Welcome to SMART DRIVE Company Support! Message us anytime for booking help, bank transfers, or bonus queries.",
    mediaData: null,
    durationSec: null,
    lat: null,
    lng: null,
    address: null,
    time: "09:30 AM",
    createdAt: new Date(Date.now() - 6e4).toISOString()
  });
  insertIgnoreChat.run({
    id: "c_zubair_1",
    orderId: "SD-984214",
    senderRole: "driver",
    senderName: "Zubair Al Balushi",
    msgType: "text",
    text: "Assalam o alaikum! On my way to Al Rashidiya 1, Ajman pickup point.",
    mediaData: null,
    durationSec: null,
    lat: null,
    lng: null,
    address: null,
    time: "09:52 AM",
    createdAt: new Date(Date.now() - 9e4).toISOString()
  });
  const txCount = db.prepare("SELECT COUNT(*) as c FROM wallet_transactions").get().c;
  if (txCount === 0) {
    const insertTx = db.prepare(`
      INSERT INTO wallet_transactions (id, userId, roleScope, txType, title, subtitle, amountAed, amountText, status, bank, iban, orderId, iconName, isPositive, createdAt)
      VALUES (@id, @userId, @roleScope, @txType, @title, @subtitle, @amountAed, @amountText, @status, @bank, @iban, @orderId, @iconName, @isPositive, @createdAt)
    `);
    insertTx.run({
      id: "wh-c1",
      userId: "u_cust_tariq",
      roleScope: "customer",
      txType: "Withdraw",
      title: "Bank Withdraw \xB7 Emirates NBD",
      subtitle: "IBAN: AE12 0260 \u2022\u2022\u2022\u2022 4820 \xB7 15 Nov 2026",
      amountAed: 1e3,
      amountText: "- 1,000.00 AED",
      status: "Transferred",
      bank: "Emirates NBD",
      iban: "AE12 0260 \u2022\u2022\u2022\u2022 4820",
      orderId: null,
      iconName: "account_balance",
      isPositive: 0,
      createdAt: new Date(Date.now() - 1728e5).toISOString()
    });
    insertTx.run({
      id: "wh-c2",
      userId: "u_cust_tariq",
      roleScope: "customer",
      txType: "Bonus",
      title: "Customer Join & Referral Bonus",
      subtitle: "Welcome + Referral Credit \xB7 14 Nov 2026",
      amountAed: 100,
      amountText: "+ 100.00 AED",
      status: "Instant Paid",
      bank: "SMART DRIVE Bonus",
      iban: "Wallet",
      orderId: null,
      iconName: "card_giftcard",
      isPositive: 1,
      createdAt: new Date(Date.now() - 2592e5).toISOString()
    });
    insertTx.run({
      id: "wh-d1",
      userId: "u_drv_rashid",
      roleScope: "driver",
      txType: "Trip Earning",
      title: "Trip Earning \xB7 Order #SD-984210",
      subtitle: "Al Quoz \u279C Mussafah \xB7 Pickup 1 Ton",
      amountAed: 235.05,
      amountText: "+ 235.05 AED",
      status: "Paid",
      bank: "Escrow Payout",
      iban: "Driver Wallet",
      orderId: "#SD-984210",
      iconName: "local_shipping",
      isPositive: 1,
      createdAt: new Date(Date.now() - 36e5).toISOString()
    });
    insertTx.run({
      id: "wh-d2",
      userId: "u_drv_rashid",
      roleScope: "driver",
      txType: "Cash Payment",
      title: "Cash Collected \xB7 Order #SD-984180",
      subtitle: "Customer Cash Collected on Delivery",
      amountAed: 20.58,
      amountText: "+ 20.58 AED",
      status: "Cash In Hand",
      bank: "Cash",
      iban: "Hand Cash",
      orderId: "#SD-984180",
      iconName: "payments",
      isPositive: 1,
      createdAt: new Date(Date.now() - 864e5).toISOString()
    });
    insertTx.run({
      id: "wh-d3",
      userId: "u_drv_rashid",
      roleScope: "driver",
      txType: "Bonus",
      title: "Welcome Driver Bonus",
      subtitle: "Verified Driver Activation Reward",
      amountAed: 50,
      amountText: "+ 50.00 AED",
      status: "Paid",
      bank: "Bonus Pool",
      iban: "Driver Wallet",
      orderId: null,
      iconName: "card_giftcard",
      isPositive: 1,
      createdAt: new Date(Date.now() - 1728e5).toISOString()
    });
    insertTx.run({
      id: "wh-d4",
      userId: "u_drv_rashid",
      roleScope: "driver",
      txType: "Withdraw",
      title: "Bank Withdraw \xB7 Emirates NBD",
      subtitle: "IBAN: AE12 0260 \u2022\u2022\u2022\u2022 4820 \xB7 Completed",
      amountAed: 2500,
      amountText: "- 2,500.00 AED",
      status: "Paid",
      bank: "Emirates NBD",
      iban: "AE12 0260 \u2022\u2022\u2022\u2022 4820",
      orderId: null,
      iconName: "account_balance",
      isPositive: 0,
      createdAt: new Date(Date.now() - 2592e5).toISOString()
    });
  }
  const cardCount = db.prepare("SELECT COUNT(*) as c FROM saved_cards").get().c;
  if (cardCount === 0) {
    const insertCard = db.prepare(`
      INSERT INTO saved_cards (id, bank, type, network, last4, cardHolder, exp, isDefault, logoBg, logoText)
      VALUES (@id, @bank, @type, @network, @last4, @cardHolder, @exp, @isDefault, @logoBg, @logoText)
    `);
    for (const c of DEFAULT_SAVED_CARDS) {
      insertCard.run({ ...c, isDefault: c.isDefault ? 1 : 0 });
    }
  }
  const defaultMasterAdminObj = {
    name: DEFAULT_MASTER_ADMIN.name,
    mobile: SUPER_ADMIN_DEFAULT_MOBILE,
    gmail: DEFAULT_MASTER_ADMIN.gmail,
    pin: SUPER_ADMIN_DEFAULT_PIN,
    createdAt: DEFAULT_MASTER_ADMIN.createdAt,
    isSetupComplete: true,
    faceRegistered: false,
    faceLockEnabled: false,
    faceDescriptor: null,
    faceLockoutUntil: 0,
    failedFaceAttempts: 0,
    lastLogin: "Today \xB7 10:45 AM"
  };
  const settingsRow = db.prepare("SELECT valueJson FROM admin_settings WHERE key = 'singleton'").get();
  if (!settingsRow) {
    const initialSettings = {
      masterAdmin: defaultMasterAdminObj,
      companyContact: DEFAULT_COMPANY_CONTACT,
      commissionPct: 18,
      masterConfig: DEFAULT_MASTER_CONFIG
    };
    db.prepare("INSERT INTO admin_settings (key, valueJson) VALUES ('singleton', ?)").run(
      JSON.stringify(initialSettings)
    );
  } else {
    try {
      const parsed = JSON.parse(settingsRow.valueJson);
      let changed = false;
      if (!parsed.masterAdmin || !String(parsed.masterAdmin.mobile || "").trim()) {
        parsed.masterAdmin = {
          ...defaultMasterAdminObj,
          pinFix0588070355Applied: true
        };
        changed = true;
      } else {
        const curMobile = String(parsed.masterAdmin.mobile || "").trim();
        if (curMobile === "+971 50 123 4567" || curMobile === "971501234567" || curMobile === "0501234567") {
          parsed.masterAdmin.mobile = SUPER_ADMIN_DEFAULT_MOBILE;
          if (!parsed.masterAdmin.pin || String(parsed.masterAdmin.pin) === "84920194") {
            parsed.masterAdmin.pin = SUPER_ADMIN_DEFAULT_PIN;
          }
          changed = true;
        }
        if (!parsed.masterAdmin.pinFix0588070355Applied) {
          parsed.masterAdmin.mobile = SUPER_ADMIN_DEFAULT_MOBILE;
          parsed.masterAdmin.pin = SUPER_ADMIN_DEFAULT_PIN;
          parsed.masterAdmin.failedFaceAttempts = 0;
          parsed.masterAdmin.faceLockoutUntil = 0;
          parsed.masterAdmin.pinFix0588070355Applied = true;
          changed = true;
        }
        if (!parsed.masterAdmin.pin) {
          parsed.masterAdmin.pin = SUPER_ADMIN_DEFAULT_PIN;
          changed = true;
        }
        if (typeof parsed.masterAdmin.faceLockEnabled !== "boolean") {
          parsed.masterAdmin.faceLockEnabled = false;
          changed = true;
        }
      }
      const isLegacyBrokenAsset = (s) => !s || s.includes("lh3.googleusercontent.com/aida/") || s.includes("/assets/aistudio/file_00000000") || s.includes("smart_choice_44444444_80bd4da0.png") || s.includes("/assets/services/svc_drive.jpg") || s.includes("/assets/services/svc_drive_logo.jpg") || s.includes("/src/assets/images/smartdrive_") || s.includes("smartdrive_bike_courier_") || s.includes("smartdrive_city_sedan_") || s.includes("smartdrive_3ton_truck_") || s.includes("IMG-20261119-WA0090_515fa8d2.jpg") || s.includes("IMG-20261118-WA0064_1__a6f87992.jpg") || s.includes("IMG-20261118-WA0079_956c97f7.jpg") || s.includes("smart_fleet_banner_1795429374714.jpg");
      const sanitizeMediaUrl = (url, fallback) => {
        const s = typeof url === "string" ? url.trim() : "";
        return isLegacyBrokenAsset(s) ? fallback : s;
      };
      if (parsed.masterConfig) {
        const nextLogo = sanitizeMediaUrl(parsed.masterConfig.logoUrl, IMAGES.logo);
        if (parsed.masterConfig.logoUrl !== nextLogo) {
          parsed.masterConfig.logoUrl = nextLogo;
          changed = true;
        }
        const vp = parsed.masterConfig.vehiclePricing;
        if (vp) {
          const vehicleFallbacks = [
            ["bike", IMAGES.bike],
            ["car", IMAGES.car],
            ["pickup1ton", IMAGES.pickup1Ton],
            ["pickup3ton", IMAGES.pickup3Ton],
            ["recovery", IMAGES.recovery],
            ["pickup15ton", IMAGES.pickup15Ton]
          ];
          for (const [vid, fb] of vehicleFallbacks) {
            if (vp[vid]) {
              const curPhoto = String(vp[vid].photo || "");
              if (isLegacyBrokenAsset(curPhoto)) {
                vp[vid].photo = fb;
                changed = true;
              }
            }
          }
        }
        if (Array.isArray(parsed.masterConfig.ads)) {
          const adFallbacks = [IMAGES.adPromoVideo, IMAGES.adExpressVideo, IMAGES.pickup3Ton];
          parsed.masterConfig.ads = parsed.masterConfig.ads.map((ad, idx) => {
            const cur = String(ad.mediaUrl || "");
            const idStr = String(ad.id || "");
            const isVideoUrl = /^(data:video\/|blob:)/i.test(cur) || /\.(mp4|webm|mov|m4v|ogg)(\?|$)/i.test(cur);
            if (isLegacyBrokenAsset(cur)) {
              changed = true;
              const nextUrl = adFallbacks[idx % adFallbacks.length];
              return {
                ...ad,
                mediaUrl: nextUrl,
                type: /\.(mp4|webm|mov|m4v|ogg)(\?|$)/i.test(nextUrl) ? "video" : ad.type
              };
            }
            if (idStr === "ad-1" && !isVideoUrl && (!cur || cur === IMAGES.pickup1Ton || cur.includes("339d26f8-aad9-4e59-a922-78f23193858e_2dfcf88b.jpeg"))) {
              changed = true;
              return {
                ...ad,
                type: "video",
                duration: 12e3,
                tag: "Smart Drive Live Video",
                title: "Fast Bike, Car & Cargo Fleet 24/7",
                text: "Verified drivers ready in minutes \u2014 Bike, Car, Pickup 1T, 3T & Recovery.",
                mediaUrl: IMAGES.adPromoVideo,
                country: "all"
              };
            }
            if (idStr === "ad-2" && !isVideoUrl) {
              changed = true;
              return {
                ...ad,
                type: "video",
                duration: 1e4,
                mediaUrl: IMAGES.adExpressVideo
              };
            }
            return ad;
          });
        }
        if (Array.isArray(parsed.masterConfig.customFeatures)) {
          parsed.masterConfig.customFeatures = parsed.masterConfig.customFeatures.map((feat) => {
            const cur = String(feat.photo || "");
            if (isLegacyBrokenAsset(cur)) {
              changed = true;
              return {
                ...feat,
                photo: String(feat.id || "").includes("bike") ? IMAGES.bike : IMAGES.car
              };
            }
            return feat;
          });
        }
        if (parsed.masterConfig.headerMedia) {
          const curPoster = String(parsed.masterConfig.headerMedia.posterUrl || "");
          if (isLegacyBrokenAsset(curPoster)) {
            parsed.masterConfig.headerMedia.posterUrl = IMAGES.headerBanner;
            changed = true;
          }
          if (!parsed.masterConfig.headerMedia.lightWhiteOverlayMigrated) {
            parsed.masterConfig.headerMedia = {
              ...parsed.masterConfig.headerMedia,
              mode: "video",
              overlayTint: "#FFFFFF",
              overlayOpacity: 55,
              lightWhiteOverlayMigrated: true
            };
            changed = true;
          }
        }
        if (parsed.masterConfig.appName === "Smart Drive") {
          parsed.masterConfig.appName = "SMART DRIVE";
          changed = true;
        }
      }
      if (changed) {
        db.prepare("UPDATE admin_settings SET valueJson = ? WHERE key = 'singleton'").run(JSON.stringify(parsed));
      }
    } catch {
      const initialSettings = {
        masterAdmin: { ...defaultMasterAdminObj, pinFix0588070355Applied: true },
        companyContact: DEFAULT_COMPANY_CONTACT,
        commissionPct: 18,
        masterConfig: DEFAULT_MASTER_CONFIG
      };
      db.prepare("UPDATE admin_settings SET valueJson = ? WHERE key = 'singleton'").run(
        JSON.stringify(initialSettings)
      );
    }
  }
  const ADMIN_PORTAL_FULL_PERMS = {
    canEditSubProfiles: true,
    canManagePhotos: true,
    canEditContacts: true,
    canManageAreaMap: true,
    canEditItemCommission: true,
    canBlockUnblock: true,
    canVerifyDocuments: true,
    canEditPrices: true,
    canEditOrderStatus: true
  };
  const ADMIN_PORTAL_LIMITED_PERMS = {
    canEditSubProfiles: false,
    canManagePhotos: false,
    canEditContacts: false,
    canManageAreaMap: false,
    canEditItemCommission: false,
    canBlockUnblock: false,
    canVerifyDocuments: false,
    canEditPrices: false,
    canEditOrderStatus: false
  };
  function hashAdminPortalPassword(password) {
    const salt = crypto.randomBytes(16).toString("hex");
    const derived = crypto.scryptSync(password.trim(), salt, 64).toString("hex");
    return `${salt}:${derived}`;
  }
  const seededAdminAccounts = [
    {
      id: "staff-faisal-super",
      name: "Faisal",
      idNumber: "3840105092523",
      mobileNumber: "03404000950",
      email: "muhammadfaisalshahzad4@gmail.com",
      password: "Faisal123",
      pinCode: "12345678",
      role: "super_admin",
      status: "ACTIVE",
      permissions: ADMIN_PORTAL_FULL_PERMS,
      createdAt: "2026-01-01"
    },
    {
      id: "staff-super-1",
      name: "Chief Super Admin",
      idNumber: "ADM-SUP-001",
      mobileNumber: "+971501110001",
      email: "super@smartchoice.ae",
      password: "admin",
      pinCode: "12345678",
      role: "super_admin",
      status: "ACTIVE",
      permissions: ADMIN_PORTAL_FULL_PERMS,
      createdAt: "2026-01-01"
    },
    {
      id: "staff-sub-1",
      name: "Ayesha Khan (Dubai Ops)",
      idNumber: "ADM-SUB-002",
      mobileNumber: "+971501110002",
      email: "sub@smartchoice.ae",
      password: "sub123",
      pinCode: "23456789",
      role: "sub_admin",
      status: "ACTIVE",
      permissions: ADMIN_PORTAL_FULL_PERMS,
      createdAt: "2026-03-10"
    },
    {
      id: "staff-support-1",
      name: "Bilal Ahmed (Support Desk)",
      idNumber: "ADM-SPT-003",
      mobileNumber: "+971501110003",
      email: "support@smartchoice.ae",
      password: "sup123",
      pinCode: "34567890",
      role: "support_admin",
      status: "ACTIVE",
      permissions: ADMIN_PORTAL_LIMITED_PERMS,
      createdAt: "2026-04-12"
    },
    {
      id: "staff-account-1",
      name: "Zainab Tariq (Finance)",
      idNumber: "ADM-ACC-004",
      mobileNumber: "+971501110004",
      email: "accounts@smartchoice.ae",
      password: "acc123",
      pinCode: "45678901",
      role: "account_admin",
      status: "ACTIVE",
      permissions: ADMIN_PORTAL_LIMITED_PERMS,
      createdAt: "2026-05-01"
    }
  ];
  const findAdminByEmailStmt = db.prepare("SELECT id, status FROM admin_accounts WHERE LOWER(TRIM(email)) = LOWER(TRIM(?))");
  const insertAdminSeedStmt = db.prepare(`
    INSERT INTO admin_accounts (
      id, name, idNumber, mobileNumber, email, passwordHash, pinCode, role, status, permissionsJson, lastLoginAt, createdAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
  `);
  for (const seed of seededAdminAccounts) {
    const existing = findAdminByEmailStmt.get(seed.email);
    if (!existing) {
      insertAdminSeedStmt.run(
        seed.id,
        seed.name,
        seed.idNumber,
        seed.mobileNumber,
        seed.email.trim().toLowerCase(),
        hashAdminPortalPassword(seed.password),
        seed.pinCode,
        seed.role,
        seed.status,
        JSON.stringify(seed.permissions),
        seed.createdAt
      );
    } else if (seed.email === "muhammadfaisalshahzad4@gmail.com" && existing.status !== "ACTIVE") {
      db.prepare("UPDATE admin_accounts SET status = 'ACTIVE' WHERE id = ?").run(existing.id);
    }
  }
  const faisalCredsMigrated = db.prepare("SELECT key FROM admin_settings WHERE key = 'faisal_default_creds_v2'").get();
  if (!faisalCredsMigrated) {
    const faisalRow = db.prepare(
      "SELECT id FROM admin_accounts WHERE id = 'staff-faisal-super' OR LOWER(TRIM(email)) = 'muhammadfaisalshahzad4@gmail.com'"
    ).get();
    if (faisalRow) {
      db.prepare(
        "UPDATE admin_accounts SET name = ?, email = ?, passwordHash = ?, pinCode = ?, status = 'ACTIVE' WHERE id = ?"
      ).run(
        "Faisal",
        "muhammadfaisalshahzad4@gmail.com",
        hashAdminPortalPassword("Faisal123"),
        "12345678",
        faisalRow.id
      );
    }
    db.prepare(`INSERT OR REPLACE INTO admin_settings (key, valueJson) VALUES ('faisal_default_creds_v2', '"done"')`).run();
  }
  const insertSpecialDriver = db.prepare(`
    INSERT OR IGNORE INTO users (
      id, role, name, phone, email, photo, countryCode, city, language,
      vehicleType, vehicleLabel, plateNumber, emiratesIdFront, emiratesIdBack,
      licensePhoto, vehicleRegPhoto, vehiclePhoto, approvalStatus, isOnline,
      walletBalance, bonusBalance, todayEarning, weekEarning, completedTrips,
      tripBonusProgress, cashInHand, cardTotal, cashTotal, walletTotal, rating, currentLat, currentLng, createdAt
    ) VALUES (
      @id, @role, @name, @phone, @email, @photo, @countryCode, @city, @language,
      @vehicleType, @vehicleLabel, @plateNumber, @emiratesIdFront, @emiratesIdBack,
      @licensePhoto, @vehicleRegPhoto, @vehiclePhoto, @approvalStatus, @isOnline,
      @walletBalance, @bonusBalance, @todayEarning, @weekEarning, @completedTrips,
      @tripBonusProgress, @cashInHand, @cardTotal, @cashTotal, @walletTotal, @rating, @currentLat, @currentLng, @createdAt
    )
  `);
  insertSpecialDriver.run({
    id: "u_drv_recovery",
    role: "driver",
    name: "Saeed Al Falasi",
    phone: "+971 50 774 3310",
    email: "saeed.recovery@smartdrive.ae",
    photo: IMAGES.driverAvatar,
    countryCode: "ae",
    city: "Dubai",
    language: "en",
    vehicleType: "recovery",
    vehicleLabel: "Recovery",
    plateNumber: "55210 DXB",
    emiratesIdFront: "verified",
    emiratesIdBack: "verified",
    licensePhoto: "verified",
    vehicleRegPhoto: "verified",
    vehiclePhoto: IMAGES.recovery,
    approvalStatus: "approved",
    isOnline: 1,
    walletBalance: 0,
    bonusBalance: 0,
    todayEarning: 0,
    weekEarning: 0,
    completedTrips: 0,
    tripBonusProgress: 0,
    cashInHand: 0,
    cardTotal: 0,
    cashTotal: 0,
    walletTotal: 0,
    rating: 4.9,
    currentLat: 25.1972,
    currentLng: 55.2744,
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  });
  insertSpecialDriver.run({
    id: "u_drv_15ton",
    role: "driver",
    name: "Imran Siddiqui",
    phone: "+971 50 618 9920",
    email: "imran.15ton@smartdrive.ae",
    photo: IMAGES.driverAvatar,
    countryCode: "ae",
    city: "Dubai",
    language: "en",
    vehicleType: "pickup15ton",
    vehicleLabel: "Pickup 1.5 Ton",
    plateNumber: "31904 DXB",
    emiratesIdFront: "verified",
    emiratesIdBack: "verified",
    licensePhoto: "verified",
    vehicleRegPhoto: "verified",
    vehiclePhoto: IMAGES.pickup15Ton,
    approvalStatus: "approved",
    isOnline: 1,
    walletBalance: 0,
    bonusBalance: 0,
    todayEarning: 0,
    weekEarning: 0,
    completedTrips: 0,
    tripBonusProgress: 0,
    cashInHand: 0,
    cardTotal: 0,
    cashTotal: 0,
    walletTotal: 0,
    rating: 4.9,
    currentLat: 25.1342,
    currentLng: 55.2289,
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  });
  const vehicleImgPairs = [
    ["bike", IMAGES.bike],
    ["car", IMAGES.car],
    ["pickup1ton", IMAGES.pickup1Ton],
    ["pickup3ton", IMAGES.pickup3Ton],
    ["recovery", IMAGES.recovery],
    ["pickup15ton", IMAGES.pickup15Ton]
  ];
  for (const [vid, imgUrl] of vehicleImgPairs) {
    db.prepare(
      "UPDATE vehicles SET photo = ? WHERE id = ? AND (photo IS NULL OR photo = '' OR photo LIKE '%lh3.googleusercontent.com/aida/%' OR photo LIKE '%/assets/aistudio/file_00000000%' OR photo LIKE '%IMG-20261119-WA0090_515fa8d2.jpg%' OR photo LIKE '%IMG-20261118-WA0064_1__a6f87992.jpg%' OR photo LIKE '%IMG-20261118-WA0079_956c97f7.jpg%')"
    ).run(imgUrl, vid);
    db.prepare(
      "UPDATE users SET vehiclePhoto = ? WHERE vehicleType = ? AND (vehiclePhoto LIKE '%lh3.googleusercontent.com/aida/%' OR vehiclePhoto LIKE '%/assets/aistudio/file_00000000%' OR vehiclePhoto LIKE '%IMG-20261119-WA0090_515fa8d2.jpg%' OR vehiclePhoto LIKE '%IMG-20261118-WA0064_1__a6f87992.jpg%' OR vehiclePhoto LIKE '%IMG-20261118-WA0079_956c97f7.jpg%')"
    ).run(imgUrl, vid);
  }
  db.prepare(
    "UPDATE orders SET pickupPhoto = ? WHERE pickupPhoto LIKE '%lh3.googleusercontent.com/aida/%' OR pickupPhoto LIKE '%/assets/aistudio/file_00000000%' OR pickupPhoto LIKE '%IMG-20261119-WA0090_515fa8d2.jpg%'"
  ).run(IMAGES.pickup1Ton);
  db.prepare(
    "UPDATE orders SET deliveryPhoto = ? WHERE deliveryPhoto LIKE '%lh3.googleusercontent.com/aida/%' OR deliveryPhoto LIKE '%/assets/aistudio/file_00000000%'"
  ).run(IMAGES.car);
  const badCustomerCredits = db.prepare(
    `SELECT id, userId, title, amountAed FROM wallet_transactions
       WHERE roleScope = 'customer' AND isPositive = 1`
  ).all();
  for (const row of badCustomerCredits) {
    const tLower = String(row.title || "").toLowerCase();
    const isAllowed = tLower.includes("bonus") || tLower.includes("refund") || tLower.includes("add funds") || tLower.includes("top-up") || tLower.includes("top up") || tLower.includes("udhar") || tLower.includes("welcome") || tLower.includes("mobile account received");
    const isErroneousPayCredit = !isAllowed && (tLower.includes("payment added") || tLower.includes("paid via") || tLower.includes("payment received") || tLower.includes("payment sent to provider"));
    if (isErroneousPayCredit) {
      const amt = Number(row.amountAed || 0);
      if (amt > 0) {
        db.prepare("UPDATE users SET walletBalance = MAX(0, walletBalance - ?) WHERE id = ?").run(
          amt,
          row.userId
        );
      }
      db.prepare(
        `UPDATE wallet_transactions
         SET txType = 'External Payment',
             title = ?,
             status = 'Wallet Unchanged',
             isPositive = 0
         WHERE id = ?`
      ).run(`Payment Sent To Provider (Corrected \xB7 ${row.title})`, row.id);
    }
  }
}
function syncVehiclesTable(mc, fallbackCommPct = 18) {
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const upsertVehicle = db.prepare(`
    INSERT INTO vehicles (
      id, sortOrder, name, shortName, eta, photo, baseFareAed, perKmAed,
      commissionPct, active, capacity, description, updatedAt
    ) VALUES (
      @id, @sortOrder, @name, @shortName, @eta, @photo, @baseFareAed, @perKmAed,
      @commissionPct, @active, @capacity, @description, @updatedAt
    )
    ON CONFLICT(id) DO UPDATE SET
      sortOrder = excluded.sortOrder,
      name = excluded.name,
      shortName = excluded.shortName,
      eta = excluded.eta,
      photo = excluded.photo,
      baseFareAed = excluded.baseFareAed,
      perKmAed = excluded.perKmAed,
      commissionPct = excluded.commissionPct,
      active = excluded.active,
      capacity = excluded.capacity,
      description = excluded.description,
      updatedAt = excluded.updatedAt
  `);
  VEHICLE_ORDER.forEach((vid, index) => {
    const resolved = getResolvedVehicleSpec(vid, mc.vehiclePricing);
    const rawComm = mc.vehicleCommissions?.[vid];
    const commPct = typeof rawComm === "number" && Number.isFinite(rawComm) ? rawComm : fallbackCommPct;
    upsertVehicle.run({
      id: vid,
      sortOrder: index + 1,
      name: resolved.name,
      shortName: resolved.shortName,
      eta: resolved.eta,
      photo: resolved.photo,
      baseFareAed: resolved.baseFareAed,
      perKmAed: resolved.perKmAed,
      commissionPct: commPct,
      active: resolved.active ? 1 : 0,
      capacity: resolved.capacity,
      description: resolved.desc,
      updatedAt: nowIso
    });
  });
}
seedDatabaseIfEmpty();
function clampCommPct(val, fallback = 18) {
  if (val === void 0 || val === null || val === "") return fallback;
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(100, Math.round(n * 100) / 100));
}
function clampSearchRadiusKm(val, fallback = 20) {
  if (val === void 0 || val === null || val === "") return fallback;
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.max(1, Math.min(5e3, Math.round(n)));
}
var DEFAULT_SERVICE_RADIUS_KM_SERVER = {
  eats: 99,
  mart: 50,
  spa: 50,
  marketplace: 100,
  taxi: 50,
  delivery: 50,
  homeservices: 50,
  drive: 20
};
function normalizeServiceRadiusMapServer(raw, driveFallback = 20) {
  const src = raw && typeof raw === "object" ? raw : {};
  const out = {};
  for (const [k, defVal] of Object.entries(DEFAULT_SERVICE_RADIUS_KM_SERVER)) {
    const fb = k === "drive" ? clampSearchRadiusKm(driveFallback, 20) : defVal;
    out[k] = clampSearchRadiusKm(src[k], fb);
  }
  return out;
}
function getServiceRadiusKmServer(serviceId) {
  const settings = getSettings();
  const svc = normalizeServiceKeyServer(serviceId || "eats") || "eats";
  const map = normalizeServiceRadiusMapServer(
    settings.serviceRadiusKm,
    settings.masterConfig?.driverSearchRadiusKm ?? 20
  );
  return clampSearchRadiusKm(map[svc], DEFAULT_SERVICE_RADIUS_KM_SERVER[svc] ?? 50);
}
function haversineDistanceKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => deg * Math.PI / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}
var CITY_COORD_LOOKUP = [
  { keywords: ["dubai", "al quoz", "deira", "jebel ali", "marina", "downtown"], lat: 25.2048, lng: 55.2708 },
  { keywords: ["abu dhabi", "mussafah", "khalifa", "yas"], lat: 24.4539, lng: 54.3773 },
  { keywords: ["sharjah"], lat: 25.3463, lng: 55.4209 },
  { keywords: ["ajman"], lat: 25.4052, lng: 55.5136 },
  { keywords: ["al ain"], lat: 24.1302, lng: 55.8023 },
  { keywords: ["ras al khaimah", "rak"], lat: 25.7895, lng: 55.9432 },
  { keywords: ["fujairah"], lat: 25.1288, lng: 56.3265 },
  { keywords: ["umm al quwain", "uaq"], lat: 25.5647, lng: 55.5552 },
  { keywords: ["riyadh"], lat: 24.7136, lng: 46.6753 },
  { keywords: ["jeddah"], lat: 21.4858, lng: 39.1925 },
  { keywords: ["dammam", "khobar"], lat: 26.4207, lng: 50.0888 },
  { keywords: ["doha"], lat: 25.2854, lng: 51.531 },
  { keywords: ["muscat"], lat: 23.588, lng: 58.3829 },
  { keywords: ["kuwait"], lat: 29.3759, lng: 47.9774 },
  { keywords: ["manama", "bahrain"], lat: 26.2285, lng: 50.586 },
  { keywords: ["lahore"], lat: 31.5204, lng: 74.3587 },
  { keywords: ["karachi"], lat: 24.8607, lng: 67.0011 },
  { keywords: ["islamabad", "rawalpindi"], lat: 33.6844, lng: 73.0479 },
  { keywords: ["mumbai"], lat: 19.076, lng: 72.8777 },
  { keywords: ["delhi"], lat: 28.6139, lng: 77.209 },
  { keywords: ["london"], lat: 51.5074, lng: -0.1278 },
  { keywords: ["new york"], lat: 40.7128, lng: -74.006 },
  { keywords: ["cairo"], lat: 30.0444, lng: 31.2357 },
  { keywords: ["dhaka"], lat: 23.8103, lng: 90.4125 },
  { keywords: ["manila"], lat: 14.5995, lng: 120.9842 }
];
function resolveCityCoordinates(city, countryCode) {
  const normalizedCity = String(city || "").trim().toLowerCase();
  if (normalizedCity) {
    const match = CITY_COORD_LOOKUP.find((entry) => entry.keywords.some((kw) => normalizedCity.includes(kw)));
    if (match) return { lat: match.lat, lng: match.lng };
  }
  const cc = String(countryCode || "ae").toLowerCase();
  if (cc === "pk") return { lat: 31.5204, lng: 74.3587 };
  if (cc === "in") return { lat: 19.076, lng: 72.8777 };
  if (cc === "sa") return { lat: 24.7136, lng: 46.6753 };
  if (cc === "qa") return { lat: 25.2854, lng: 51.531 };
  if (cc === "gb") return { lat: 51.5074, lng: -0.1278 };
  if (cc === "us") return { lat: 40.7128, lng: -74.006 };
  return { lat: 25.2048, lng: 55.2708 };
}
function resolveDriverCoordinates(driverRow) {
  const lat = Number(driverRow.currentLat);
  const lng = Number(driverRow.currentLng);
  if (Number.isFinite(lat) && Number.isFinite(lng) && (Math.abs(lat) > 1e-3 || Math.abs(lng) > 1e-3)) {
    return { lat, lng };
  }
  return resolveCityCoordinates(
    typeof driverRow.city === "string" ? driverRow.city : void 0,
    typeof driverRow.countryCode === "string" ? driverRow.countryCode : void 0
  );
}
function parseRejectedDriverIds(raw) {
  if (Array.isArray(raw)) return raw.map((x) => String(x));
  if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.map((x) => String(x));
    } catch {
      return [];
    }
  }
  return [];
}
function serializeOrderRow(row) {
  const regionIso = normalizeCountryIso(String(row.regionCode || "AE"));
  const orderCountry = getCountryDisplayName(regionIso);
  const orderCity = extractCityFromText(String(row.pickup || "")) || "";
  return {
    ...row,
    countryCode: regionIso,
    orderCountry,
    orderCity,
    autoSettled: Boolean(row.autoSettled),
    rejectedDriverIds: parseRejectedDriverIds(row.rejectedDriverIds)
  };
}
function normalizeServiceKeyServer(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (s === "smart_drive" || s === "smart-drive") return "drive";
  if (s === "taxi_service" || s === "taxi-service") return "taxi";
  if (s === "home_service" || s === "home-services" || s === "home_services") return "homeservices";
  if (s === "spa_center" || s === "spa-center") return "spa";
  return s;
}
function normalizeCanonicalVehicleServer(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (!s || s === "any" || s === "all" || s === "standard") return "";
  if (s === "bike" || s === "bike-taxi" || s === "eats_bike" || s === "mart_bike" || s === "e-bike" || s === "ebike" || s === "bicycle" || s.includes("bike") || s.includes("motorbike") || s.includes("scooter") || s.includes("motorcycle") || s.includes("bicycle")) {
    return "bike";
  }
  if (s === "recovery" || s.includes("recovery") || s.includes("tow") || s.includes("flatbed") || s.includes("breakdown")) {
    return "recovery";
  }
  if (s === "pickup15ton" || s === "pickup1_5ton" || s.includes("1.5") || s.includes("15ton") || s.includes("2 ton")) {
    return "pickup15ton";
  }
  if (s === "pickup3ton" || s.includes("3 ton") || s.includes("3ton") || s.includes("heavy")) {
    return "pickup3ton";
  }
  if (s === "pickup1ton" || s.includes("1 ton") || s.includes("1ton") || s.includes("pickup") || s.includes("mini truck")) {
    return "pickup1ton";
  }
  if (s === "taxi" || s === "cab" || s === "comfort" || s === "vip" || s === "economy" || s === "executive" || s.includes("taxi") || s.includes("cab")) {
    return "taxi";
  }
  if (s === "car" || s === "sedan" || s === "suv" || s === "hatchback" || s.includes("car") || s.includes("sedan") || s.includes("suv") || s.includes("van")) {
    return "car";
  }
  return "";
}
function vehiclesStrictlyMatchServer(requestedRaw, partnerRaw, serviceIdRaw, partnerServiceIdRaw) {
  const reqVeh = normalizeCanonicalVehicleServer(requestedRaw);
  if (!reqVeh) return true;
  const partnerVeh = normalizeCanonicalVehicleServer(partnerRaw);
  const svc = normalizeServiceKeyServer(serviceIdRaw);
  const partnerSvc = normalizeServiceKeyServer(partnerServiceIdRaw);
  const rawPartnerTrim = String(partnerRaw || "").trim();
  if (reqVeh === "bike") {
    return partnerVeh === "bike";
  }
  if (svc === "taxi" && (reqVeh === "taxi" || reqVeh === "car")) {
    if (partnerVeh === "bike" || partnerVeh === "recovery" || partnerVeh === "pickup1ton" || partnerVeh === "pickup15ton" || partnerVeh === "pickup3ton") {
      return false;
    }
    if (partnerVeh === "taxi" || partnerVeh === "car") return true;
    if (rawPartnerTrim) return true;
    return partnerSvc === "taxi";
  }
  if (!partnerVeh) {
    return false;
  }
  return reqVeh === partnerVeh;
}
function isPlaceholderPartnerIdServer(pid) {
  const clean = String(pid || "").trim();
  if (!clean) return true;
  if (/^drv\d+$/i.test(clean)) return true;
  const prefixes = [
    "partner-",
    "prov-",
    "no-partner-",
    "SP-",
    "u_drv_",
    "taxi-captain-",
    "rest-",
    "store-",
    "shop-",
    "mart-",
    "eats-",
    "spa-",
    "hs-",
    "tech-"
  ];
  return prefixes.some((prefix) => clean.startsWith(prefix));
}
function homeServiceSkillsMatchServer(partnerSkillsOrSpecialty, requestedHint) {
  const hint = String(requestedHint || "").trim().toLowerCase();
  if (!hint) return true;
  const rawSkills = Array.isArray(partnerSkillsOrSpecialty) ? partnerSkillsOrSpecialty : String(partnerSkillsOrSpecialty || "").split(/[,;|/]+/);
  const cleanedSkills = rawSkills.map((s) => String(s || "").trim().toLowerCase()).filter(Boolean);
  if (cleanedSkills.length === 0) return true;
  const canonicalGroups = [
    { canonical: "plumbing", aliases: ["plumb", "pipe", "leak", "tap", "drain", "sanitary", "water"] },
    { canonical: "electrical", aliases: ["electri", "wiring", "breaker", "switch", "socket", "power", "lighting"] },
    { canonical: "ac", aliases: ["ac ", "hvac", "air condition", "cooling", "compressor", "chiller", "duct"] },
    { canonical: "cleaning", aliases: ["clean", "maid", "deep clean", "sanitize", "housekeeping"] },
    { canonical: "painting", aliases: ["paint", "wall", "coating", "decor"] },
    { canonical: "carpentry", aliases: ["carpent", "wood", "furniture", "door", "cabinet"] },
    { canonical: "appliance", aliases: ["appliance", "fridge", "washing machine", "oven", "microwave", "dishwasher"] },
    { canonical: "pest", aliases: ["pest", "termite", "cockroach", "fumigat"] },
    { canonical: "handyman", aliases: ["handyman", "general", "fix", "repair", "maintenance", "drill", "mount"] },
    { canonical: "gardening", aliases: ["garden", "lawn", "landscape", "tree"] }
  ];
  const extractCategories = (text) => {
    const t = ` ${text.toLowerCase()} `;
    const found = /* @__PURE__ */ new Set();
    for (const g of canonicalGroups) {
      if (g.aliases.some((a) => t.includes(a))) {
        found.add(g.canonical);
      }
    }
    return found;
  };
  const hintCats = extractCategories(hint);
  if (hintCats.size > 0) {
    for (const sk of cleanedSkills) {
      const skCats = extractCategories(sk);
      for (const c of hintCats) {
        if (skCats.has(c)) return true;
      }
    }
    return false;
  }
  return cleanedSkills.some((sk) => {
    if (hint.includes(sk) || sk.includes(hint)) return true;
    const words = sk.split(/\s+/).filter((w) => w.length >= 3);
    return words.some((w) => hint.includes(w));
  });
}
var SINGLE_ACTIVE_ORDER_LOCK_ERROR_SERVER = "Pehle chal raha order complete karein! Ek waqt me sirf 1 order accept kar sakte hain.";
function hasPartnerActiveRideOrderServer(partnerId, excludeOrderId) {
  const pid = String(partnerId || "").trim();
  if (!pid || pid.startsWith("partner-") || pid.startsWith("prov-") || pid.startsWith("no-partner-")) {
    return { hasActive: false };
  }
  const exId = excludeOrderId ? String(excludeOrderId).trim() : null;
  try {
    const activeDriveRow = exId ? db.prepare(
      "SELECT id FROM orders WHERE driverId = ? AND status IN ('accepted', 'in_transit') AND id != ? LIMIT 1"
    ).get(pid, exId) : db.prepare(
      "SELECT id FROM orders WHERE driverId = ? AND status IN ('accepted', 'in_transit') LIMIT 1"
    ).get(pid);
    if (activeDriveRow?.id) {
      return { hasActive: true, activeOrderId: String(activeDriveRow.id) };
    }
    const activeSvcRow = exId ? db.prepare(
      "SELECT id FROM service_orders WHERE partnerId = ? AND (serviceId IN ('drive', 'taxi') OR rawServiceId IN ('drive', 'taxi')) AND bookingStatus IN ('accepted', 'in_progress') AND id != ? LIMIT 1"
    ).get(pid, exId) : db.prepare(
      "SELECT id FROM service_orders WHERE partnerId = ? AND (serviceId IN ('drive', 'taxi') OR rawServiceId IN ('drive', 'taxi')) AND bookingStatus IN ('accepted', 'in_progress') LIMIT 1"
    ).get(pid);
    if (activeSvcRow?.id) {
      return { hasActive: true, activeOrderId: String(activeSvcRow.id) };
    }
  } catch {
  }
  return { hasActive: false };
}
function findBestDriverWithRadiusExpansion(params) {
  const initialRadiusKm = clampSearchRadiusKm(params.initialRadiusKm, 20);
  const excludeSet = new Set(params.excludeDriverIds || []);
  const targetIso = normalizeCountryIso(params.countryCode || "AE");
  const pickupCity = String(params.pickupCity || "").trim();
  const preferredId = !isPlaceholderPartnerIdServer(params.preferredDriverId) ? String(params.preferredDriverId || "").trim() : "";
  const reqVehicle = normalizeCanonicalVehicleServer(params.vehicleType) || params.vehicleType;
  const partnerServiceMap = /* @__PURE__ */ new Map();
  try {
    const regSvcRows = db.prepare("SELECT id, serviceId, originalServiceId FROM partner_registrations").all();
    for (const r of regSvcRows) {
      partnerServiceMap.set(
        String(r.id),
        normalizeServiceKeyServer(r.originalServiceId || r.serviceId || "drive")
      );
    }
  } catch {
  }
  const sameCountryOnlineSameVehicle = db.prepare("SELECT * FROM users WHERE role = 'driver' AND approvalStatus = 'approved'").all().filter((d) => {
    const did = String(d.id || "");
    if (excludeSet.has(did)) return false;
    if (!Boolean(d.isOnline)) return false;
    const drvIso = normalizeCountryIso(
      String(d.countryCode || detectCountryIsoFromPhone(String(d.phone || "")) || "")
    );
    if (!isSameCountry(drvIso, targetIso)) return false;
    const regSvc = partnerServiceMap.get(did);
    if (regSvc && regSvc !== "drive") return false;
    return vehiclesStrictlyMatchServer(reqVehicle, String(d.vehicleType || d.vehicleLabel || ""), "drive");
  });
  if (sameCountryOnlineSameVehicle.length === 0) {
    return null;
  }
  const isSameCityDrv = (d) => Boolean(pickupCity && d.city && citiesMatch(String(d.city), pickupCity));
  const freeDrivers = sameCountryOnlineSameVehicle.filter(
    (d) => !hasPartnerActiveRideOrderServer(String(d.id || "")).hasActive
  );
  const availableBase = freeDrivers.length > 0 ? freeDrivers : sameCountryOnlineSameVehicle;
  const sameCitySameVehicle = availableBase.filter((d) => isSameCityDrv(d));
  const pool = preferredId && availableBase.some((d) => String(d.id || "") === preferredId) ? availableBase : sameCitySameVehicle.length > 0 ? sameCitySameVehicle : availableBase;
  const nowMs = Date.now();
  const ranked = pool.map((drv) => {
    const coords = resolveDriverCoordinates(drv);
    const distanceKm = haversineDistanceKm(params.pickupLat, params.pickupLng, coords.lat, coords.lng);
    const featuredUntilMs = drv.featuredUntil ? Date.parse(String(drv.featuredUntil)) : NaN;
    const approvedAtMs = drv.approvedAt ? Date.parse(String(drv.approvedAt)) : NaN;
    const isSevenDayFeatured = Number.isFinite(featuredUntilMs) && featuredUntilMs >= nowMs || Number.isFinite(approvedAtMs) && nowMs - approvedAtMs <= 7 * 24 * 60 * 60 * 1e3;
    const idStr = String(drv.id || "");
    const isPreferred = Boolean(preferredId && idStr === preferredId);
    const isCustomRegistered = !idStr.startsWith("u_drv_");
    const sameCityMatch = isSameCityDrv(drv);
    return { drv, distanceKm, isSevenDayFeatured, isCustomRegistered, sameCityMatch, isPreferred };
  }).sort((a, b) => {
    if (a.isPreferred !== b.isPreferred) {
      return a.isPreferred ? -1 : 1;
    }
    if (a.sameCityMatch !== b.sameCityMatch) {
      return a.sameCityMatch ? -1 : 1;
    }
    if (Math.abs(a.distanceKm - b.distanceKm) < 5 && a.isCustomRegistered !== b.isCustomRegistered) {
      return a.isCustomRegistered ? -1 : 1;
    }
    return a.distanceKm - b.distanceKm;
  });
  const pickBestInRing = (maxRadiusKm) => {
    const inRing = ranked.filter((item) => item.distanceKm <= maxRadiusKm);
    if (inRing.length === 0) return void 0;
    return inRing.find((item) => item.isSevenDayFeatured) ?? inRing[0];
  };
  const searchSteps = [initialRadiusKm];
  const chosen = pickBestInRing(initialRadiusKm);
  if (!chosen) {
    return null;
  }
  return {
    driver: chosen.drv,
    driverDistanceKm: chosen.distanceKm,
    searchRadiusKm: initialRadiusKm,
    matchedRadiusKm: initialRadiusKm,
    autoExpanded: false,
    searchSteps
  };
}
function findBestServicePartner(params) {
  const targetSvc = normalizeServiceKeyServer(params.rawServiceId || params.serviceId);
  const maxRadiusKm = clampSearchRadiusKm(
    params.maxRadiusKm,
    getServiceRadiusKmServer(targetSvc)
  );
  const targetIso = normalizeCountryIso(params.countryCode || "AE");
  const orderCity = String(params.city || extractCityFromText(params.address || "") || "").trim();
  const excludeSet = new Set((params.excludePartnerIds || []).map((x) => String(x).trim()).filter(Boolean));
  const reqVehicle = normalizeCanonicalVehicleServer(params.vehicleType) || normalizeCanonicalVehicleServer(params.specialtyHint);
  const orderCoords = typeof params.customerLat === "number" && Number.isFinite(params.customerLat) && typeof params.customerLng === "number" && Number.isFinite(params.customerLng) ? { lat: params.customerLat, lng: params.customerLng } : resolveCityCoordinates(orderCity, targetIso.toLowerCase());
  const userRows = db.prepare("SELECT * FROM users WHERE role = 'driver'").all();
  const userById = new Map(userRows.map((u) => [String(u.id), u]));
  const regRows = db.prepare("SELECT * FROM partner_registrations").all();
  const candidates = [];
  const seenIds = /* @__PURE__ */ new Set();
  for (const row of regRows) {
    const id = String(row.id || "").trim();
    if (!id || seenIds.has(id)) continue;
    seenIds.add(id);
    let rec = {};
    try {
      rec = row.recordJson ? JSON.parse(String(row.recordJson)) : {};
    } catch {
      rec = {};
    }
    const usr = userById.get(id);
    const pSvc = normalizeServiceKeyServer(
      String(row.originalServiceId || row.serviceId || rec.originalServiceId || rec.serviceId || "")
    );
    const approval = String(usr?.approvalStatus || row.approvalStatus || rec.approvalStatus || "pending").toLowerCase();
    const pCountry = normalizeCountryIso(String(row.countryCode || usr?.countryCode || rec.countryCode || ""));
    const rp = rec.registrationProfile || {};
    const rpDrive = rp.driveDetails || {};
    const rpTaxi = rp.taxiDetails || {};
    const rpDel = rp.deliveryDetails || {};
    const rpHome = rp.homeServiceDetails || {};
    const rpSkills = Array.isArray(rpHome.skills) ? rpHome.skills.map((s) => String(s || "").trim()).filter(Boolean) : [];
    const vd = rec.vehicleDetails || {};
    const pVeh = String(
      rec.vehicleType || vd.vehicleType || rpDel.vehicleType || rpDrive.vehicleType || rpTaxi.carModel || usr?.vehicleType || ""
    );
    const pSpecialty = [
      ...rpSkills,
      String(row.specialty || rec.specialty || "")
    ].filter(Boolean).join(", ");
    const pPlate = String(
      rec.plateNumber || vd.vehicleNumberPlate || rpDel.plateNumber || rpDrive.plateNumber || rpTaxi.plateNumber || usr?.plateNumber || ""
    );
    const pOnline = usr ? Boolean(usr.isOnline) : rec.isOnline === true;
    const pCity = String(row.city || usr?.city || rp.city || "").trim();
    const liveLoc = rp.liveLocation || rp.mapPin || {};
    const lat = typeof rec.currentLat === "number" && Number.isFinite(rec.currentLat) ? rec.currentLat : typeof usr?.currentLat === "number" && Number.isFinite(usr.currentLat) ? usr.currentLat : typeof liveLoc.lat === "number" && Number.isFinite(liveLoc.lat) ? liveLoc.lat : resolveCityCoordinates(pCity, pCountry.toLowerCase()).lat;
    const lng = typeof rec.currentLng === "number" && Number.isFinite(rec.currentLng) ? rec.currentLng : typeof usr?.currentLng === "number" && Number.isFinite(usr.currentLng) ? usr.currentLng : typeof liveLoc.lng === "number" && Number.isFinite(liveLoc.lng) ? liveLoc.lng : resolveCityCoordinates(pCity, pCountry.toLowerCase()).lng;
    if (excludeSet.has(id)) continue;
    if (approval !== "approved" || !pOnline) continue;
    if (!isSameCountry(pCountry, targetIso)) continue;
    if (targetSvc && pSvc && pSvc !== targetSvc) continue;
    if ((targetSvc === "drive" || targetSvc === "taxi" || targetSvc === "delivery") && reqVehicle && !vehiclesStrictlyMatchServer(reqVehicle, pVeh, targetSvc, pSvc)) {
      continue;
    }
    if (targetSvc === "homeservices" && params.specialtyHint && pSpecialty && !homeServiceSkillsMatchServer(pSpecialty, params.specialtyHint)) {
      continue;
    }
    const validPrefId = params.preferredPartnerId && !isPlaceholderPartnerIdServer(params.preferredPartnerId) ? params.preferredPartnerId : void 0;
    const dist = haversineDistanceKm(orderCoords.lat, orderCoords.lng, lat, lng);
    const sameCity = Boolean(orderCity && pCity && citiesMatch(pCity, orderCity));
    candidates.push({
      id,
      name: String(rp.businessName || row.name || rec.name || "Partner"),
      serviceId: pSvc,
      countryCode: pCountry,
      city: pCity,
      vehicleType: pVeh,
      plateNumber: pPlate,
      isOnline: pOnline,
      approvalStatus: approval,
      lat,
      lng,
      distanceKm: dist,
      sameCity,
      isPreferred: Boolean(validPrefId && validPrefId === id)
    });
  }
  if (targetSvc === "drive" || targetSvc === "taxi") {
    for (const usr of userRows) {
      const id = String(usr.id || "").trim();
      if (!id || seenIds.has(id) || excludeSet.has(id)) continue;
      if (String(usr.approvalStatus || "").toLowerCase() !== "approved" || !Boolean(usr.isOnline)) continue;
      const pCountry = normalizeCountryIso(String(usr.countryCode || ""));
      if (!isSameCountry(pCountry, targetIso)) continue;
      const pVeh = String(usr.vehicleType || usr.vehicleLabel || "");
      if (reqVehicle && !vehiclesStrictlyMatchServer(reqVehicle, pVeh, targetSvc, targetSvc)) continue;
      const validPrefId = params.preferredPartnerId && !isPlaceholderPartnerIdServer(params.preferredPartnerId) ? params.preferredPartnerId : void 0;
      const pCity = String(usr.city || "").trim();
      const coords = resolveDriverCoordinates(usr);
      const dist = haversineDistanceKm(orderCoords.lat, orderCoords.lng, coords.lat, coords.lng);
      candidates.push({
        id,
        name: String(usr.name || "Partner"),
        serviceId: targetSvc,
        countryCode: pCountry,
        city: pCity,
        vehicleType: pVeh,
        plateNumber: String(usr.plateNumber || ""),
        isOnline: true,
        approvalStatus: "approved",
        lat: coords.lat,
        lng: coords.lng,
        distanceKm: dist,
        sameCity: Boolean(orderCity && pCity && citiesMatch(pCity, orderCity)),
        isPreferred: Boolean(validPrefId && validPrefId === id)
      });
    }
  }
  const inRangeCandidates = candidates.filter((c) => c.distanceKm <= maxRadiusKm);
  if (inRangeCandidates.length === 0) return null;
  const requireSingleActive = targetSvc === "taxi" || targetSvc === "drive";
  inRangeCandidates.sort((a, b) => {
    if (requireSingleActive) {
      const aBusy = hasPartnerActiveRideOrderServer(a.id).hasActive;
      const bBusy = hasPartnerActiveRideOrderServer(b.id).hasActive;
      if (aBusy !== bBusy) return aBusy ? 1 : -1;
    }
    if (a.isPreferred !== b.isPreferred) return a.isPreferred ? -1 : 1;
    if (a.sameCity !== b.sameCity) return a.sameCity ? -1 : 1;
    return a.distanceKm - b.distanceKm;
  });
  const best = inRangeCandidates[0];
  return {
    id: best.id,
    name: best.name,
    city: best.city,
    vehicleType: best.vehicleType,
    plateNumber: best.plateNumber,
    distanceKm: best.distanceKm
  };
}
function upsertGlobalAutoTransactionForOrder(orderRow, statusOverride) {
  const orderId = String(orderRow.id);
  const customerId = String(orderRow.customerId || "u_cust_tariq");
  const customer = db.prepare("SELECT * FROM users WHERE id = ?").get(customerId);
  const fallbackCountry = String(orderRow.regionCode || customer?.countryCode || "ae");
  const country = detectCountryFromPhone(
    customer ? String(customer.phone || "") : void 0,
    fallbackCountry
  );
  const totalAed = Number(orderRow.totalAmount ?? 0);
  const commPct = clampCommPct(orderRow.adminCommissionPct, 18);
  const adminShareAed = orderRow.adminCommission !== void 0 && orderRow.adminCommission !== null ? Number(orderRow.adminCommission) : Number((totalAed * commPct / 100).toFixed(2));
  const driverShareAed = orderRow.driverNet !== void 0 && orderRow.driverNet !== null ? Number(orderRow.driverNet) : Number((totalAed - adminShareAed).toFixed(2));
  const rate = Number(country.rateFromAed || 1);
  const status = statusOverride || (String(orderRow.status) === "completed" || String(orderRow.paymentMethod) !== "cash" ? "Success" : "Pending");
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const existing = db.prepare("SELECT id, settledAt FROM global_auto_transactions WHERE orderId = ?").get(orderId);
  if (existing) {
    db.prepare(`
      UPDATE global_auto_transactions SET
        status = ?,
        settledAt = COALESCE(settledAt, ?)
      WHERE id = ?
    `).run(status, status === "Success" ? nowIso : null, existing.id);
    return;
  }
  db.prepare(`
    INSERT INTO global_auto_transactions (
      id, orderId, payerId, payerName, payerPhoto, driverId, driverName,
      countryCode, countryName, countryFlag, currencyCode, currencySymbol, exchangeRate,
      paymentMethod, totalAed, adminCommissionPct, adminShareAed, driverShareAed,
      localAmount, localAdminShare, localDriverShare, status, settledAt, createdAt
    ) VALUES (
      @id, @orderId, @payerId, @payerName, @payerPhoto, @driverId, @driverName,
      @countryCode, @countryName, @countryFlag, @currencyCode, @currencySymbol, @exchangeRate,
      @paymentMethod, @totalAed, @adminCommissionPct, @adminShareAed, @driverShareAed,
      @localAmount, @localAdminShare, @localDriverShare, @status, @settledAt, @createdAt
    )
  `).run({
    id: `gap_${orderId}`,
    orderId,
    payerId: customerId,
    payerName: String(customer?.name || orderRow.customerName || "Customer"),
    payerPhoto: String(customer?.photo || IMAGES.customerAvatar),
    driverId: String(orderRow.driverId || ""),
    driverName: String(orderRow.driverName || "Driver"),
    countryCode: country.countryCode,
    countryName: country.name,
    countryFlag: country.flag,
    currencyCode: country.code,
    currencySymbol: country.symbol,
    exchangeRate: rate,
    paymentMethod: String(orderRow.paymentMethod || "card"),
    totalAed,
    adminCommissionPct: commPct,
    adminShareAed,
    driverShareAed,
    localAmount: Number((totalAed * rate).toFixed(2)),
    localAdminShare: Number((adminShareAed * rate).toFixed(2)),
    localDriverShare: Number((driverShareAed * rate).toFixed(2)),
    status,
    settledAt: status === "Success" ? nowIso : null,
    createdAt: String(orderRow.createdAt || nowIso)
  });
}
function backfillGlobalAutoTransactions() {
  const allOrders = db.prepare("SELECT * FROM orders ORDER BY createdAt DESC").all();
  for (const ord of allOrders) {
    upsertGlobalAutoTransactionForOrder(ord);
    if (String(ord.status) === "completed") {
      db.prepare("UPDATE orders SET autoSettled = 1 WHERE id = ?").run(String(ord.id));
    }
  }
}
backfillGlobalAutoTransactions();
function sanitizeConfigAsset(url, fallback) {
  const s = typeof url === "string" ? url.trim() : "";
  return !s || s.includes("lh3.googleusercontent.com/aida/") || s.includes("/assets/aistudio/file_00000000") || s.includes("smart_choice_44444444_80bd4da0.png") || s.includes("/assets/services/svc_drive.jpg") || s.includes("/assets/services/svc_drive_logo.jpg") || s.includes("/src/assets/images/smartdrive_") || s.includes("smartdrive_bike_courier_") || s.includes("smartdrive_city_sedan_") || s.includes("smartdrive_3ton_truck_") || s.includes("IMG-20261119-WA0090_515fa8d2.jpg") || s.includes("IMG-20261118-WA0064_1__a6f87992.jpg") || s.includes("IMG-20261118-WA0079_956c97f7.jpg") ? fallback : s;
}
function mergeMasterConfig(raw) {
  const base = DEFAULT_MASTER_CONFIG;
  if (!raw) return base;
  const resolveVeh = (vid) => {
    const merged = { ...base.vehiclePricing[vid], ...raw.vehiclePricing?.[vid] || {} };
    merged.photo = sanitizeConfigAsset(merged.photo, base.vehiclePricing[vid].photo || "");
    return merged;
  };
  return {
    ...base,
    ...raw,
    logoUrl: sanitizeConfigAsset(raw.logoUrl, base.logoUrl),
    referralBonusAed: Math.max(0, Number(raw.referralBonusAed ?? base.referralBonusAed ?? 50)),
    customerReferralBonusAed: Math.max(
      0,
      Number(raw.customerReferralBonusAed ?? raw.referralBonusAed ?? base.customerReferralBonusAed ?? 25)
    ),
    partnerReferralBonusAed: Math.max(
      0,
      Number(raw.partnerReferralBonusAed ?? raw.referralBonusAed ?? base.partnerReferralBonusAed ?? 60)
    ),
    otpMode: "live",
    adminLiveOtpChannel: raw.adminLiveOtpChannel === "sms" ? "sms" : "whatsapp",
    whatsappBusinessNumber: typeof raw.whatsappBusinessNumber === "string" ? raw.whatsappBusinessNumber.trim() : base.whatsappBusinessNumber || "",
    whatsappPhoneNumberId: typeof raw.whatsappPhoneNumberId === "string" ? raw.whatsappPhoneNumberId.trim() : base.whatsappPhoneNumberId || "",
    whatsappAccessToken: typeof raw.whatsappAccessToken === "string" ? raw.whatsappAccessToken.trim() : base.whatsappAccessToken || "",
    whatsappTemplateName: typeof raw.whatsappTemplateName === "string" ? raw.whatsappTemplateName.trim() : base.whatsappTemplateName || "",
    firebaseApiKey: typeof raw.firebaseApiKey === "string" ? raw.firebaseApiKey.trim() : base.firebaseApiKey || "",
    ads: Array.isArray(raw.ads) ? raw.ads.map((ad, idx) => {
      const nextUrl = sanitizeConfigAsset(
        ad.mediaUrl,
        [IMAGES.adPromoVideo, IMAGES.adExpressVideo, IMAGES.pickup3Ton][idx % 3]
      );
      const isVid = /^(data:video\/|blob:)/i.test(nextUrl) || /\.(mp4|webm|mov|m4v|ogg)(\?|$)/i.test(nextUrl);
      return {
        ...ad,
        mediaUrl: nextUrl,
        type: isVid ? "video" : ad.type
      };
    }) : base.ads,
    whatYouCanSend: Array.isArray(raw.whatYouCanSend) ? raw.whatYouCanSend : base.whatYouCanSend,
    customFeatures: Array.isArray(raw.customFeatures) ? raw.customFeatures.map((f) => ({
      ...f,
      photo: sanitizeConfigAsset(f.photo, String(f.id || "").includes("bike") ? IMAGES.bike : IMAGES.car)
    })) : base.customFeatures,
    vehiclePricing: {
      bike: resolveVeh("bike"),
      car: resolveVeh("car"),
      pickup1ton: resolveVeh("pickup1ton"),
      pickup3ton: resolveVeh("pickup3ton"),
      recovery: resolveVeh("recovery"),
      pickup15ton: resolveVeh("pickup15ton")
    },
    vehicleCommissions: {
      bike: clampCommPct(raw.vehicleCommissions?.bike, base.vehicleCommissions?.bike ?? 18),
      car: clampCommPct(raw.vehicleCommissions?.car, base.vehicleCommissions?.car ?? 18),
      pickup1ton: clampCommPct(raw.vehicleCommissions?.pickup1ton, base.vehicleCommissions?.pickup1ton ?? 18),
      pickup3ton: clampCommPct(raw.vehicleCommissions?.pickup3ton, base.vehicleCommissions?.pickup3ton ?? 18),
      recovery: clampCommPct(raw.vehicleCommissions?.recovery, base.vehicleCommissions?.recovery ?? 18),
      pickup15ton: clampCommPct(raw.vehicleCommissions?.pickup15ton, base.vehicleCommissions?.pickup15ton ?? 18)
    },
    driverSearchRadiusKm: clampSearchRadiusKm(raw.driverSearchRadiusKm, base.driverSearchRadiusKm ?? 20),
    autoPaymentRoutingEnabled: typeof raw.autoPaymentRoutingEnabled === "boolean" ? raw.autoPaymentRoutingEnabled : base.autoPaymentRoutingEnabled !== false,
    autoVerifyDocuments: typeof raw.autoVerifyDocuments === "boolean" ? raw.autoVerifyDocuments : Boolean(base.autoVerifyDocuments),
    autoApproveDocs6Hours: typeof raw.autoApproveDocs6Hours === "boolean" ? raw.autoApproveDocs6Hours : base.autoApproveDocs6Hours !== false,
    autoApproveHours: typeof raw.autoApproveHours === "number" && Number.isFinite(raw.autoApproveHours) && raw.autoApproveHours >= 1 ? Math.round(raw.autoApproveHours) : base.autoApproveHours ?? 6,
    headerMedia: {
      mode: raw.headerMedia?.mode === "photo" || raw.headerMedia?.mode === "solid" ? raw.headerMedia.mode : "video",
      videoUrl: sanitizeConfigAsset(raw.headerMedia?.videoUrl, base.headerMedia?.videoUrl || IMAGES.headerVideoDay),
      posterUrl: sanitizeConfigAsset(raw.headerMedia?.posterUrl, base.headerMedia?.posterUrl || IMAGES.headerBanner),
      autoplay: typeof raw.headerMedia?.autoplay === "boolean" ? raw.headerMedia.autoplay : true,
      loop: typeof raw.headerMedia?.loop === "boolean" ? raw.headerMedia.loop : true,
      muted: typeof raw.headerMedia?.muted === "boolean" ? raw.headerMedia.muted : true,
      playbackRate: typeof raw.headerMedia?.playbackRate === "number" && Number.isFinite(raw.headerMedia.playbackRate) ? Math.max(0.5, Math.min(2, raw.headerMedia.playbackRate)) : 1,
      overlayOpacity: typeof raw.headerMedia?.overlayOpacity === "number" && Number.isFinite(raw.headerMedia.overlayOpacity) ? Math.max(0, Math.min(90, Math.round(raw.headerMedia.overlayOpacity))) : 55,
      overlayTint: raw.headerMedia?.overlayTint === "#0F1E36" || raw.headerMedia?.overlayTint === "#000000" || raw.headerMedia?.overlayTint === "#020617" || raw.headerMedia?.overlayTint === "#FFFFFF" ? raw.headerMedia.overlayTint : "#FFFFFF",
      blurPx: typeof raw.headerMedia?.blurPx === "number" && Number.isFinite(raw.headerMedia.blurPx) ? Math.max(0, Math.min(6, Math.round(raw.headerMedia.blurPx))) : 0,
      showOnCustomer: typeof raw.headerMedia?.showOnCustomer === "boolean" ? raw.headerMedia.showOnCustomer : true,
      showOnDriver: typeof raw.headerMedia?.showOnDriver === "boolean" ? raw.headerMedia.showOnDriver : true,
      showOnLogin: typeof raw.headerMedia?.showOnLogin === "boolean" ? raw.headerMedia.showOnLogin : true,
      showOnAdmin: typeof raw.headerMedia?.showOnAdmin === "boolean" ? raw.headerMedia.showOnAdmin : true,
      lightWhiteOverlayMigrated: typeof raw.headerMedia?.lightWhiteOverlayMigrated === "boolean" ? raw.headerMedia.lightWhiteOverlayMigrated : base.headerMedia?.lightWhiteOverlayMigrated ?? true
    },
    balanceVisibility: {
      showPartnerBalance: typeof raw.balanceVisibility?.showPartnerBalance === "boolean" ? raw.balanceVisibility.showPartnerBalance : true,
      showCustomerBalance: typeof raw.balanceVisibility?.showCustomerBalance === "boolean" ? raw.balanceVisibility.showCustomerBalance : true,
      showCompanyBalance: typeof raw.balanceVisibility?.showCompanyBalance === "boolean" ? raw.balanceVisibility.showCompanyBalance : true,
      ...raw.balanceVisibility?.updatedAt ? { updatedAt: String(raw.balanceVisibility.updatedAt) } : {}
    }
  };
}
function normalizeManagerPermissions(raw) {
  return {
    orders: Boolean(raw?.orders),
    payments: Boolean(raw?.payments),
    drivers: Boolean(raw?.drivers),
    customers: Boolean(raw?.customers),
    chat: Boolean(raw?.chat)
  };
}
function getSettings() {
  const row = db.prepare("SELECT valueJson FROM admin_settings WHERE key = 'singleton'").get();
  if (!row) {
    seedDatabaseIfEmpty();
    return getSettings();
  }
  const parsed = JSON.parse(row.valueJson);
  parsed.masterConfig = mergeMasterConfig(parsed.masterConfig);
  parsed.serviceRadiusKm = normalizeServiceRadiusMapServer(
    parsed.serviceRadiusKm,
    parsed.masterConfig?.driverSearchRadiusKm ?? 20
  );
  parsed.managers = Array.isArray(parsed.managers) ? parsed.managers : [];
  if (!parsed.masterAdmin || !String(parsed.masterAdmin.mobile || "").trim()) {
    parsed.masterAdmin = {
      name: DEFAULT_MASTER_ADMIN.name,
      mobile: SUPER_ADMIN_DEFAULT_MOBILE,
      gmail: DEFAULT_MASTER_ADMIN.gmail,
      pin: SUPER_ADMIN_DEFAULT_PIN,
      pinFix0588070355Applied: true,
      createdAt: DEFAULT_MASTER_ADMIN.createdAt,
      isSetupComplete: true,
      faceRegistered: false,
      faceLockEnabled: false,
      faceDescriptor: null,
      faceLockoutUntil: 0,
      failedFaceAttempts: 0,
      lastLogin: "Today \xB7 10:45 AM"
    };
    saveSettings(parsed);
  } else if (!parsed.masterAdmin.pinFix0588070355Applied) {
    parsed.masterAdmin.mobile = SUPER_ADMIN_DEFAULT_MOBILE;
    parsed.masterAdmin.pin = SUPER_ADMIN_DEFAULT_PIN;
    parsed.masterAdmin.pinFix0588070355Applied = true;
    saveSettings(parsed);
  }
  if (typeof parsed.masterAdmin.faceLockEnabled !== "boolean") {
    parsed.masterAdmin.faceLockEnabled = false;
  }
  parsed.masterAdmin.faceLockoutUntil = 0;
  parsed.masterAdmin.failedFaceAttempts = 0;
  return parsed;
}
function saveSettings(next) {
  db.prepare("UPDATE admin_settings SET valueJson = ? WHERE key = 'singleton'").run(JSON.stringify(next));
}
function applyCompanyReferralBonus(newUserId, referralCodeRaw) {
  const cleanCode = String(referralCodeRaw || "").trim().toUpperCase();
  if (!cleanCode) return { applied: false };
  const newUser = db.prepare("SELECT * FROM users WHERE id = ?").get(newUserId);
  if (!newUser || String(newUser.referredBy || "").trim()) {
    return { applied: false };
  }
  const referrer = db.prepare("SELECT * FROM users WHERE UPPER(COALESCE(referralCode, '')) = ? OR UPPER(id) = ?").get(cleanCode, cleanCode);
  if (!referrer || String(referrer.id) === String(newUser.id)) {
    return { applied: false };
  }
  const settings = getSettings();
  const referrerRole = referrer.role === "driver" ? "driver" : "customer";
  const bonusAed = Math.max(
    0,
    referrerRole === "driver" ? Number(
      settings.masterConfig?.partnerReferralBonusAed ?? settings.masterConfig?.referralBonusAed ?? 60
    ) : Number(
      settings.masterConfig?.customerReferralBonusAed ?? settings.masterConfig?.referralBonusAed ?? settings.masterConfig?.welcomeBonusAed ?? 25
    )
  );
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const newUserName = String(newUser.name || "New User");
  const referrerId = String(referrer.id);
  db.prepare("UPDATE users SET referredBy = ? WHERE id = ?").run(referrerId, newUserId);
  if (bonusAed > 0) {
    db.prepare(
      "UPDATE users SET bonusBalance = COALESCE(bonusBalance, 0) + ?, referralBonusAed = COALESCE(referralBonusAed, 0) + ?, referralCount = COALESCE(referralCount, 0) + 1 WHERE id = ?"
    ).run(bonusAed, bonusAed, referrerId);
    db.prepare(`
      INSERT INTO wallet_transactions (id, userId, roleScope, txType, title, subtitle, amountAed, amountText, status, bank, iban, orderId, iconName, isPositive, createdAt)
      VALUES (?, ?, ?, 'Bonus', ?, ?, ?, ?, 'Instant Paid', 'SMART DRIVE Company', 'Referral Bonus', NULL, 'card_giftcard', 1, ?)
    `).run(
      `tx_ref_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      referrerId,
      referrerRole,
      `Company Referral Bonus (${bonusAed} AED)`,
      `${newUserName} joined SMART DRIVE via your referral link`,
      bonusAed,
      `+ ${bonusAed.toFixed(2)} AED`,
      nowIso
    );
    db.prepare(`
      INSERT INTO app_notifications (id, userId, role, title, message, kind, whatsappSent, createdAt)
      VALUES (?, ?, ?, ?, ?, 'info', 0, ?)
    `).run(
      `notif_ref_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      referrerId,
      referrerRole,
      "Company Referral Bonus Credited!",
      `${newUserName} joined SMART DRIVE using your referral link. +${bonusAed} AED bonus added to your Wallet.`,
      nowIso
    );
  } else {
    db.prepare("UPDATE users SET referralCount = COALESCE(referralCount, 0) + 1 WHERE id = ?").run(referrerId);
  }
  try {
    const joinerRoleNormalized = newUser.role === "driver" ? "partner" : "customer";
    const senderRoleNormalized = referrerRole === "driver" ? "partner" : "customer";
    db.prepare(`
      INSERT OR REPLACE INTO referral_events (
        id, action, senderId, senderRole, senderName, senderPhone, senderEmail, senderCountryCode,
        senderReferralCode, referralLink, channel, joinerId, joinerRole, joinerName, joinerPhone,
        joinerEmail, joinerCountryCode, senderRewardAmount, joinerRewardAmount, currencyCode, status, createdAtIso
      ) VALUES (?, 'JOIN', ?, ?, ?, ?, ?, ?, ?, NULL, 'Referral Link Signup', ?, ?, ?, ?, ?, ?, ?, 0, 'AED', ?, ?)
    `).run(
      `ref_join_${newUserId}_${Date.now()}`,
      referrerId,
      senderRoleNormalized,
      String(referrer.name || "SMART DRIVE Member"),
      String(referrer.phone || ""),
      String(referrer.email || ""),
      String(referrer.countryCode || "ae").toUpperCase(),
      String(referrer.referralCode || cleanCode).toUpperCase(),
      String(newUser.id),
      joinerRoleNormalized,
      newUserName,
      String(newUser.phone || ""),
      String(newUser.email || ""),
      String(newUser.countryCode || "ae").toUpperCase(),
      bonusAed,
      bonusAed > 0 ? "Joined & Rewarded" : "Joined",
      nowIso
    );
  } catch {
  }
  return {
    applied: true,
    referrerId,
    referrerName: String(referrer.name || "SMART DRIVE Member"),
    bonusAed
  };
}
function isPreviewRequest(req) {
  if (process.env.NODE_ENV !== "production") return true;
  const host = String(req?.get("host") || req?.hostname || process.env.APP_URL || "").toLowerCase();
  if (!host || host.includes("localhost") || host.includes("127.0.0.1") || host.includes("ais-dev-") || host.includes("ais-pre-")) {
    return true;
  }
  return false;
}
var MANUAL_FIREBASE_WEB_CONFIG = (() => {
  try {
    const cfgPath = path.join(process.cwd(), "firebase-applet-config.json");
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
      return {
        apiKey: String(parsed.apiKey || ""),
        authDomain: String(parsed.authDomain || ""),
        projectId: String(parsed.projectId || ""),
        firestoreDatabaseId: String(parsed.firestoreDatabaseId || ""),
        storageBucket: String(parsed.storageBucket || ""),
        messagingSenderId: String(parsed.messagingSenderId || ""),
        appId: String(parsed.appId || ""),
        measurementId: String(parsed.measurementId || "")
      };
    }
  } catch {
  }
  return {
    apiKey: "AIzaSyAdEOIDkJtA2b2m5UJq6kgzMzg0-L4Fr2g",
    authDomain: "spartan-terra-xflln.firebaseapp.com",
    projectId: "spartan-terra-xflln",
    firestoreDatabaseId: "ai-studio-remixremixremixr-72179f52-ab3c-4e5e-bd31-7559b02e295d",
    storageBucket: "spartan-terra-xflln.firebasestorage.app",
    messagingSenderId: "611242811357",
    appId: "1:611242811357:web:d1275f3e16ee1fbfeee034",
    measurementId: ""
  };
})();
function getActiveFirebaseWebConfig(settings) {
  const customApiKey = String(settings?.masterConfig?.firebaseApiKey || "").trim();
  return {
    projectId: MANUAL_FIREBASE_WEB_CONFIG.projectId,
    appId: MANUAL_FIREBASE_WEB_CONFIG.appId,
    apiKey: customApiKey || MANUAL_FIREBASE_WEB_CONFIG.apiKey,
    authDomain: MANUAL_FIREBASE_WEB_CONFIG.authDomain,
    firestoreDatabaseId: MANUAL_FIREBASE_WEB_CONFIG.firestoreDatabaseId,
    storageBucket: MANUAL_FIREBASE_WEB_CONFIG.storageBucket,
    messagingSenderId: MANUAL_FIREBASE_WEB_CONFIG.messagingSenderId,
    measurementId: MANUAL_FIREBASE_WEB_CONFIG.measurementId
  };
}
function getWhatsAppCredentials(settings) {
  const cfg = settings?.masterConfig;
  const token = String(cfg?.whatsappAccessToken || process.env.WHATSAPP_ACCESS_TOKEN || "").trim();
  const phoneNumberId = String(cfg?.whatsappPhoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID || "").trim();
  const businessNumber = String(cfg?.whatsappBusinessNumber || "").trim();
  const templateName = String(cfg?.whatsappTemplateName || process.env.WHATSAPP_TEMPLATE_NAME || "").trim();
  const templateLang = String(process.env.WHATSAPP_TEMPLATE_LANG || "en").trim();
  const apiVersion = String(process.env.WHATSAPP_API_VERSION || "v21.0").trim();
  return { token, phoneNumberId, businessNumber, templateName, templateLang, apiVersion };
}
function isWhatsAppConfigured(settings) {
  const { token, phoneNumberId } = getWhatsAppCredentials(settings);
  return Boolean(token && phoneNumberId);
}
function isTwilioSmsConfigured() {
  return Boolean(
    process.env.TWILIO_ACCOUNT_SID?.trim() && process.env.TWILIO_AUTH_TOKEN?.trim() && process.env.TWILIO_FROM_NUMBER?.trim()
  );
}
function getEffectiveOtpMode() {
  return "live";
}
function normalizeE164Digits(phone) {
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (/^(971|966|974|965|968|973|92|91|44)0\d{7,}$/.test(digits)) {
    const match = digits.match(/^(971|966|974|965|968|973|92|91|44)0(\d+)$/);
    if (match) digits = `${match[1]}${match[2]}`;
  }
  if (/^05\d{8}$/.test(digits)) {
    digits = `971${digits.slice(1)}`;
  }
  return digits;
}
async function verifyFirebaseIdTokenOnServer(idToken, expectedPhone, settings) {
  const fbCfg = getActiveFirebaseWebConfig(settings);
  const apiKey = fbCfg.apiKey;
  if (!apiKey || !idToken) {
    return { ok: false, error: "Firebase API Key or ID token missing." };
  }
  try {
    const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken })
    });
    const data = await response.json().catch(() => ({}));
    const userRec = data.users?.[0];
    if (!response.ok || !userRec?.phoneNumber) {
      return { ok: false, error: data.error?.message || "Invalid Firebase Phone OTP verification token." };
    }
    const normExpected = normalizeE164Digits(expectedPhone);
    const normActual = normalizeE164Digits(userRec.phoneNumber);
    if (!normExpected || !normActual || normActual.slice(-7) !== normExpected.slice(-7)) {
      return { ok: false, error: "Verified Firebase SMS phone number does not match entered mobile." };
    }
    return { ok: true, uid: userRec.localId, phoneNumber: userRec.phoneNumber };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Firebase token check failed." };
  }
}
async function verifyFirebaseGoogleIdTokenOnServer(idToken, settings) {
  const fbCfg = getActiveFirebaseWebConfig(settings);
  const apiKey = fbCfg.apiKey;
  if (!apiKey || !idToken) {
    return { ok: false, error: "Firebase API Key or Google ID token missing." };
  }
  try {
    const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken })
    });
    const data = await response.json().catch(() => ({}));
    const userRec = data.users?.[0];
    if (!response.ok || !userRec?.email) {
      return { ok: false, error: data.error?.message || "Invalid Firebase Google authentication token." };
    }
    return {
      ok: true,
      uid: userRec.localId,
      email: userRec.email,
      emailVerified: Boolean(userRec.emailVerified),
      displayName: userRec.displayName,
      photoUrl: userRec.photoUrl
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Firebase Google token check failed." };
  }
}
async function sendWhatsAppTextMessage(phone, bodyText, settings) {
  const { token, phoneNumberId, apiVersion } = getWhatsAppCredentials(settings);
  if (!token || !phoneNumberId) {
    return {
      ok: false,
      notConfigured: true,
      error: "WhatsApp Cloud API credentials are not filled yet in Admin -> OTP & WhatsApp Settings."
    };
  }
  const to = normalizeE164Digits(phone);
  if (to.length < 7) {
    return { ok: false, error: "User does not have a valid international mobile number for WhatsApp." };
  }
  const endpoint = `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`;
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        type: "text",
        text: {
          preview_url: false,
          body: bodyText
        }
      })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return {
        ok: false,
        error: data.error?.message || `WhatsApp API error (HTTP ${response.status}).`
      };
    }
    return { ok: true, messageId: data.messages?.[0]?.id };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Network error calling WhatsApp Business API."
    };
  }
}
function sanitizeWhatsAppTemplateParam(raw) {
  const cleaned = String(raw ?? "").replace(/[\r\n\t]+/g, " ").replace(/\s{2,}/g, " ").trim();
  return (cleaned || "-").slice(0, 900);
}
function resolveDefaultWhatsAppHeaderImageUrl() {
  const rawAppUrl = String(process.env.APP_URL || "").trim().replace(/\/$/, "");
  if (/^https:\/\/[^/\s]+/i.test(rawAppUrl)) {
    return `${rawAppUrl}/pwa-512x512.png`;
  }
  return "";
}
async function sendWhatsAppTemplateMessage(phone, templateName, templateLang, bodyParams, settings, headerImageUrl) {
  const { token, phoneNumberId, apiVersion } = getWhatsAppCredentials(settings);
  if (!token || !phoneNumberId || !templateName) {
    return {
      ok: false,
      notConfigured: true,
      error: "WhatsApp template or credentials missing."
    };
  }
  const to = normalizeE164Digits(phone);
  if (to.length < 7) {
    return { ok: false, error: "Invalid international WhatsApp number." };
  }
  const endpoint = `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`;
  const effectiveHeaderImg = headerImageUrl && /^https:\/\/[^/\s]+/i.test(headerImageUrl.trim()) ? headerImageUrl.trim() : resolveDefaultWhatsAppHeaderImageUrl();
  const attemptSend = async (opts) => {
    const components = [];
    if (opts.includeHeaderImage && effectiveHeaderImg) {
      components.push({
        type: "header",
        parameters: [
          {
            type: "image",
            image: { link: effectiveHeaderImg }
          }
        ]
      });
    }
    if (opts.includeBody && bodyParams.length > 0) {
      components.push({
        type: "body",
        parameters: bodyParams.map((val) => ({
          type: "text",
          text: sanitizeWhatsAppTemplateParam(val)
        }))
      });
    }
    const templateObj = {
      name: templateName,
      language: { code: opts.langCode || "en" },
      ...components.length > 0 ? { components } : {}
    };
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        type: "template",
        template: templateObj
      })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return {
        ok: false,
        error: data.error?.message || `WhatsApp template API error (HTTP ${response.status}).`,
        code: data.error?.code
      };
    }
    return { ok: true, messageId: data.messages?.[0]?.id };
  };
  try {
    const primaryLang = templateLang || "en";
    const altLang = primaryLang === "en" ? "en_US" : "en";
    const hasImg = Boolean(effectiveHeaderImg);
    let res = await attemptSend({
      langCode: primaryLang,
      includeBody: bodyParams.length > 0,
      includeHeaderImage: hasImg
    });
    if (!res.ok && res.code === 132001) {
      res = await attemptSend({
        langCode: altLang,
        includeBody: bodyParams.length > 0,
        includeHeaderImage: hasImg
      });
    }
    const usedLang = res.code === 132001 ? altLang : primaryLang;
    if (!res.ok && hasImg && res.code !== 200) {
      const noHdrRes = await attemptSend({
        langCode: usedLang,
        includeBody: bodyParams.length > 0,
        includeHeaderImage: false
      });
      if (noHdrRes.ok) return noHdrRes;
      if (!noHdrRes.ok && noHdrRes.code === 132001) {
        const altNoHdr = await attemptSend({
          langCode: usedLang === "en" ? "en_US" : "en",
          includeBody: bodyParams.length > 0,
          includeHeaderImage: false
        });
        if (altNoHdr.ok) return altNoHdr;
      }
    }
    if (!res.ok && bodyParams.length > 0 && res.code === 132e3) {
      return await attemptSend({
        langCode: primaryLang,
        includeBody: false,
        includeHeaderImage: false
      });
    }
    return res;
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Network error calling WhatsApp Template API."
    };
  }
}
async function sendWhatsAppOrderAlert(phone, bodyText, templateParams, settings) {
  const creds = getWhatsAppCredentials(settings);
  if (!creds.token || !creds.phoneNumberId) {
    return {
      ok: false,
      notConfigured: true,
      error: "WhatsApp Cloud API credentials are not configured."
    };
  }
  if (creds.templateName) {
    const tplRes = await sendWhatsAppTemplateMessage(
      phone,
      creds.templateName,
      creds.templateLang,
      templateParams,
      settings
    );
    if (tplRes.ok) return tplRes;
  }
  const textRes = await sendWhatsAppTextMessage(phone, bodyText, settings);
  if (textRes.ok) {
    return textRes;
  }
  return textRes;
}
async function sendTwilioSmsTextMessage(phone, bodyText) {
  const sid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const from = process.env.TWILIO_FROM_NUMBER?.trim();
  if (!sid || !authToken || !from) {
    return {
      ok: false,
      notConfigured: true,
      error: "Live SMS is not configured. Add TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN & TWILIO_FROM_NUMBER in Secrets, or switch Admin Live OTP Channel to WhatsApp."
    };
  }
  const normalizedDigits = normalizeE164Digits(phone);
  if (normalizedDigits.length < 7) {
    return { ok: false, error: "Driver mobile number is invalid for SMS delivery." };
  }
  const to = `+${normalizedDigits}`;
  const body = new URLSearchParams({
    To: to,
    From: from,
    Body: bodyText
  });
  try {
    const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${authToken}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: body.toString()
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return { ok: false, error: data.message || `SMS gateway error (HTTP ${response.status}).` };
    }
    return { ok: true, sid: data.sid };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Network error calling SMS gateway."
    };
  }
}
var sseClients = /* @__PURE__ */ new Set();
function broadcastServerEvent(eventName, payload) {
  const dataStr = `event: ${eventName}
data: ${JSON.stringify(payload)}

`;
  for (const client of sseClients) {
    try {
      client.write(dataStr);
    } catch {
      sseClients.delete(client);
    }
  }
}
var cachedVapidKeys = null;
var sentHighPriorityPushCache = /* @__PURE__ */ new Map();
function ensurePushVapidKeys() {
  if (cachedVapidKeys) return cachedVapidKeys;
  const envPub = String(process.env.VAPID_PUBLIC_KEY || "").trim();
  const envPriv = String(process.env.VAPID_PRIVATE_KEY || "").trim();
  if (envPub && envPriv) {
    cachedVapidKeys = { publicKey: envPub, privateKey: envPriv };
    webpush.setVapidDetails("mailto:alerts@smartchoiceservices.ae", envPub, envPriv);
    return cachedVapidKeys;
  }
  const existing = db.prepare("SELECT publicKey, privateKey FROM push_vapid_keys WHERE id = 'default'").get();
  if (existing?.publicKey && existing?.privateKey) {
    cachedVapidKeys = existing;
    webpush.setVapidDetails("mailto:alerts@smartchoiceservices.ae", existing.publicKey, existing.privateKey);
    return cachedVapidKeys;
  }
  const generated = webpush.generateVAPIDKeys();
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  db.prepare(
    "INSERT OR REPLACE INTO push_vapid_keys (id, publicKey, privateKey, createdAtIso) VALUES (?, ?, ?, ?)"
  ).run("default", generated.publicKey, generated.privateKey, nowIso);
  cachedVapidKeys = generated;
  webpush.setVapidDetails("mailto:alerts@smartchoiceservices.ae", generated.publicKey, generated.privateKey);
  return cachedVapidKeys;
}
try {
  ensurePushVapidKeys();
} catch {
}
async function sendHighPriorityWebPushToRow(row, payloadObj) {
  try {
    ensurePushVapidKeys();
    const sub = JSON.parse(row.subscriptionJson);
    if (!sub?.endpoint) return { ok: false };
    await webpush.sendNotification(sub, JSON.stringify(payloadObj), {
      TTL: 120,
      urgency: "high",
      topic: typeof payloadObj.topic === "string" ? payloadObj.topic.slice(0, 32) : void 0
    });
    return { ok: true };
  } catch (err) {
    const statusCode = typeof err === "object" && err !== null && "statusCode" in err ? Number(err.statusCode) : 0;
    if (statusCode === 404 || statusCode === 410) {
      try {
        db.prepare("DELETE FROM push_subscriptions WHERE endpoint = ?").run(row.endpoint);
      } catch {
      }
      return { ok: false, expired: true };
    }
    return { ok: false };
  }
}
async function dispatchHighPriorityOrderPushToPartners(orderObj) {
  const orderId = String(orderObj.id || "").trim();
  if (!orderId) return { sentCount: 0, matchedCount: 0 };
  const bookingStatus = String(orderObj.bookingStatus || orderObj.status || "pending").toLowerCase();
  if (bookingStatus !== "pending") return { sentCount: 0, matchedCount: 0 };
  const rows = db.prepare("SELECT * FROM push_subscriptions WHERE isOnline = 1").all();
  if (rows.length === 0) return { sentCount: 0, matchedCount: 0 };
  const rawSvc = String(orderObj.rawServiceId || orderObj.serviceId || "drive").trim();
  const orderSvc = normalizeServiceKeyServer(rawSvc);
  const orderCc = normalizeCountryIso(String(orderObj.countryCode || orderObj.regionCode || "AE"));
  const explicitPartnerId = String(orderObj.providerId || orderObj.partnerId || orderObj.driverId || "").trim();
  const isOpenBroadcast = !explicitPartnerId || isPlaceholderPartnerIdServer(explicitPartnerId);
  const rejectedSet = /* @__PURE__ */ new Set([
    ...Array.isArray(orderObj.rejectedPartnerIds) ? orderObj.rejectedPartnerIds.map(String) : [],
    ...Array.isArray(orderObj.passedBy) ? orderObj.passedBy.map(String) : [],
    ...Array.isArray(orderObj.rejectedDriverIds) ? orderObj.rejectedDriverIds.map(String) : []
  ]);
  const nowMs = Date.now();
  if (sentHighPriorityPushCache.size > 400) {
    for (const [k, ts] of sentHighPriorityPushCache.entries()) {
      if (nowMs - ts > 18e4) sentHighPriorityPushCache.delete(k);
    }
  }
  const matchedRows = [];
  for (const row of rows) {
    const approval = String(row.approvalStatus || "approved").toLowerCase();
    if (approval === "rejected" || approval === "blocked" || approval === "suspended") continue;
    const subCc = normalizeCountryIso(String(row.countryCode || orderCc));
    if (orderCc && subCc && !isSameCountry(orderCc, subCc)) continue;
    const subSvc = normalizeServiceKeyServer(String(row.serviceId || ""));
    if (subSvc && orderSvc && subSvc !== orderSvc) continue;
    let aliases = [];
    try {
      const parsed = row.partnerAliasesJson ? JSON.parse(row.partnerAliasesJson) : [];
      if (Array.isArray(parsed)) aliases = parsed.map((x) => String(x || "").trim()).filter(Boolean);
    } catch {
      aliases = [];
    }
    if (row.partnerId) aliases.push(row.partnerId.trim());
    if (row.partnerUid) aliases.push(row.partnerUid.trim());
    const uniqueAliases = Array.from(new Set(aliases));
    if (uniqueAliases.some((a) => rejectedSet.has(a))) continue;
    if (!isOpenBroadcast && explicitPartnerId && !uniqueAliases.includes(explicitPartnerId)) {
      continue;
    }
    const dedupeKey = `${row.endpoint}|${orderId}`;
    const lastSent = sentHighPriorityPushCache.get(dedupeKey) ?? 0;
    if (nowMs - lastSent < 9e4) continue;
    sentHighPriorityPushCache.set(dedupeKey, nowMs);
    matchedRows.push(row);
  }
  if (matchedRows.length === 0) return { sentCount: 0, matchedCount: 0 };
  const svcLabel = String(orderObj.serviceLabel || rawSvc || "Order").toUpperCase();
  const customerName = String(orderObj.customerName || "Customer");
  const summary = String(orderObj.summary || orderObj.pickup || orderObj.vehicleLabel || "New Order Request");
  const amountVal = Number(orderObj.amount ?? orderObj.totalAmount ?? 0);
  const currency = String(orderObj.currency || (orderCc === "PK" ? "PKR" : "AED"));
  const amountText = Number.isFinite(amountVal) && amountVal > 0 ? `${currency} ${amountVal.toFixed(2)}` : "";
  const payload = {
    type: "NEW_ORDER_PUSH",
    orderId,
    serviceId: orderSvc || rawSvc,
    title: `\u{1F514} Naya Order Aaya Hai! (${svcLabel})`,
    body: `#${orderId} \xB7 ${customerName}${amountText ? ` \xB7 Collect ${amountText}` : ""} \xB7 ${summary}`,
    customerName,
    amountText,
    summary,
    soundEnabled: true,
    soundUrl: "/assets/iphone_bell.wav",
    topic: `order-${orderId}`,
    url: `/?partnerOrder=${encodeURIComponent(orderId)}&service=${encodeURIComponent(orderSvc || rawSvc)}`,
    timestamp: nowMs
  };
  const results = await Promise.all(
    matchedRows.map(
      (row) => sendHighPriorityWebPushToRow(row, {
        ...payload,
        soundEnabled: Boolean(row.soundEnabled)
      })
    )
  );
  const sentCount = results.filter((r) => r.ok).length;
  return { sentCount, matchedCount: matchedRows.length };
}
var sentOrderWhatsAppCache = /* @__PURE__ */ new Map();
function resolvePartnerWhatsAppContactServer(partnerId) {
  const cleanId = String(partnerId || "").trim();
  if (!cleanId) return null;
  const regRow = db.prepare("SELECT id, name, phone, whatsappNumber, countryCode, recordJson FROM partner_registrations WHERE id = ?").get(cleanId);
  if (regRow) {
    let rec = {};
    try {
      rec = regRow.recordJson ? JSON.parse(regRow.recordJson) : {};
    } catch {
      rec = {};
    }
    const rp = rec.registrationProfile || {};
    const waCandidate = String(
      regRow.whatsappNumber || rec.whatsappNumber || rp.whatsappNumber || regRow.phone || rec.phone || rec.mobile || ""
    ).trim();
    if (normalizeE164Digits(waCandidate).length >= 7) {
      return {
        partnerId: cleanId,
        name: String(regRow.name || rec.name || "Partner"),
        whatsappNumber: waCandidate,
        countryCode: normalizeCountryIso(String(regRow.countryCode || rec.countryCode || "AE")) || "AE"
      };
    }
  }
  const userRow = db.prepare("SELECT id, name, phone, whatsappNumber, countryCode FROM users WHERE id = ?").get(cleanId);
  if (userRow) {
    const waCandidate = String(userRow.whatsappNumber || userRow.phone || "").trim();
    if (normalizeE164Digits(waCandidate).length >= 7) {
      return {
        partnerId: cleanId,
        name: String(userRow.name || "Partner"),
        whatsappNumber: waCandidate,
        countryCode: normalizeCountryIso(String(userRow.countryCode || "AE")) || "AE"
      };
    }
  }
  const riderRow = db.prepare("SELECT id, name, countryCode, recordJson FROM delivery_riders WHERE id = ? OR riderUid = ?").get(cleanId, cleanId);
  if (riderRow?.recordJson) {
    try {
      const rRec = JSON.parse(riderRow.recordJson);
      const waCandidate = String(rRec.whatsappNumber || rRec.mobile || rRec.phone || "").trim();
      if (normalizeE164Digits(waCandidate).length >= 7) {
        return {
          partnerId: String(riderRow.id || cleanId),
          name: String(riderRow.name || rRec.name || "Delivery Rider"),
          whatsappNumber: waCandidate,
          countryCode: normalizeCountryIso(String(riderRow.countryCode || rRec.countryCode || "AE")) || "AE"
        };
      }
    } catch {
    }
  }
  return null;
}
function findMatchingPartnersForOrderWhatsApp(orderObj) {
  const rawSvc = String(orderObj.rawServiceId || orderObj.serviceId || "eats").trim();
  const orderSvc = normalizeServiceKeyServer(rawSvc);
  const orderCc = normalizeCountryIso(String(orderObj.countryCode || orderObj.regionCode || "AE")) || "AE";
  const explicitPartnerId = String(orderObj.providerId || orderObj.partnerId || orderObj.driverId || "").trim();
  const rejectedSet = /* @__PURE__ */ new Set([
    ...Array.isArray(orderObj.rejectedPartnerIds) ? orderObj.rejectedPartnerIds.map(String) : [],
    ...Array.isArray(orderObj.passedBy) ? orderObj.passedBy.map(String) : [],
    ...Array.isArray(orderObj.rejectedDriverIds) ? orderObj.rejectedDriverIds.map(String) : []
  ]);
  if (explicitPartnerId && !isPlaceholderPartnerIdServer(explicitPartnerId)) {
    if (rejectedSet.has(explicitPartnerId)) return [];
    const direct = resolvePartnerWhatsAppContactServer(explicitPartnerId);
    if (direct) return [direct];
    if (orderSvc !== "taxi" && orderSvc !== "drive" && orderSvc !== "homeservices") {
      return [];
    }
  }
  const regRows = db.prepare("SELECT * FROM partner_registrations").all();
  const userRows = db.prepare("SELECT * FROM users WHERE role = 'driver'").all();
  const userById = new Map(userRows.map((u) => [String(u.id), u]));
  const reqVehicle = normalizeCanonicalVehicleServer(String(orderObj.vehicleType || "")) || normalizeCanonicalVehicleServer(String(orderObj.category || orderObj.summary || ""));
  const orderSpecialtyHint = String(orderObj.category || orderObj.summary || "");
  const orderCity = String(orderObj.orderCity || extractCityFromText(String(orderObj.customerAddress || "")) || "").trim();
  const orderCoords = typeof orderObj.customerLat === "number" && Number.isFinite(orderObj.customerLat) && typeof orderObj.customerLng === "number" && Number.isFinite(orderObj.customerLng) ? { lat: orderObj.customerLat, lng: orderObj.customerLng } : resolveCityCoordinates(orderCity, orderCc.toLowerCase());
  const maxRadiusKm = clampSearchRadiusKm(void 0, getServiceRadiusKmServer(orderSvc));
  const targets = [];
  const seenIds = /* @__PURE__ */ new Set();
  for (const row of regRows) {
    const id = String(row.id || "").trim();
    if (!id || seenIds.has(id) || rejectedSet.has(id)) continue;
    seenIds.add(id);
    let rec = {};
    try {
      rec = row.recordJson ? JSON.parse(String(row.recordJson)) : {};
    } catch {
      rec = {};
    }
    const usr = userById.get(id);
    const pSvc = normalizeServiceKeyServer(
      String(row.originalServiceId || row.serviceId || rec.originalServiceId || rec.serviceId || "")
    );
    const approval = String(usr?.approvalStatus || row.approvalStatus || rec.approvalStatus || "approved").toLowerCase();
    const pCountry = normalizeCountryIso(String(row.countryCode || usr?.countryCode || rec.countryCode || ""));
    const pOnline = usr ? Boolean(usr.isOnline) : rec.isOnline !== false;
    if (approval !== "approved" || !pOnline) continue;
    if (!isSameCountry(pCountry, orderCc)) continue;
    if (orderSvc && pSvc && pSvc !== orderSvc) continue;
    const rp = rec.registrationProfile || {};
    const rpDrive = rp.driveDetails || {};
    const rpTaxi = rp.taxiDetails || {};
    const rpDel = rp.deliveryDetails || {};
    const rpHome = rp.homeServiceDetails || {};
    const rpSkills = Array.isArray(rpHome.skills) ? rpHome.skills.map((s) => String(s || "").trim()).filter(Boolean) : [];
    const vd = rec.vehicleDetails || {};
    const pVeh = String(
      rec.vehicleType || vd.vehicleType || rpDel.vehicleType || rpDrive.vehicleType || rpTaxi.carModel || usr?.vehicleType || ""
    );
    const pSpecialty = [...rpSkills, String(row.specialty || rec.specialty || "")].filter(Boolean).join(", ");
    if ((orderSvc === "drive" || orderSvc === "taxi" || orderSvc === "delivery") && reqVehicle && !vehiclesStrictlyMatchServer(reqVehicle, pVeh, orderSvc, pSvc)) {
      continue;
    }
    if (orderSvc === "homeservices" && orderSpecialtyHint && pSpecialty && !homeServiceSkillsMatchServer(pSpecialty, orderSpecialtyHint)) {
      continue;
    }
    const waCandidate = String(
      row.whatsappNumber || rec.whatsappNumber || rp.whatsappNumber || usr?.whatsappNumber || row.phone || rec.phone || rec.mobile || usr?.phone || ""
    ).trim();
    if (normalizeE164Digits(waCandidate).length < 7) continue;
    const pCity = String(row.city || usr?.city || rp.city || "").trim();
    const liveLoc = rp.liveLocation || rp.mapPin || {};
    const lat = typeof rec.currentLat === "number" && Number.isFinite(rec.currentLat) ? rec.currentLat : typeof usr?.currentLat === "number" && Number.isFinite(usr.currentLat) ? usr.currentLat : typeof liveLoc.lat === "number" && Number.isFinite(liveLoc.lat) ? liveLoc.lat : resolveCityCoordinates(pCity, pCountry.toLowerCase()).lat;
    const lng = typeof rec.currentLng === "number" && Number.isFinite(rec.currentLng) ? rec.currentLng : typeof usr?.currentLng === "number" && Number.isFinite(usr.currentLng) ? usr.currentLng : typeof liveLoc.lng === "number" && Number.isFinite(liveLoc.lng) ? liveLoc.lng : resolveCityCoordinates(pCity, pCountry.toLowerCase()).lng;
    const distanceKm = haversineDistanceKm(orderCoords.lat, orderCoords.lng, lat, lng);
    if (distanceKm > maxRadiusKm) continue;
    targets.push({
      partnerId: id,
      name: String(rp.businessName || row.name || rec.name || "Partner"),
      whatsappNumber: waCandidate,
      countryCode: pCountry || orderCc,
      distanceKm
    });
  }
  return targets.sort((a, b) => a.distanceKm - b.distanceKm).slice(0, 5);
}
function formatWhatsAppServiceLabel(svcId) {
  const s = normalizeServiceKeyServer(svcId);
  if (s === "eats") return "Smart Eats";
  if (s === "spa") return "SPA Center";
  if (s === "mart") return "MART";
  if (s === "drive") return "Smart Drive";
  if (s === "taxi") return "Taxi Service";
  if (s === "homeservices") return "Home Service";
  if (s === "delivery") return "Delivery Boy";
  return String(svcId || "Order").toUpperCase();
}
async function dispatchOrderWhatsAppToMatchingPartners(orderObj) {
  const orderId = String(orderObj.id || "").trim();
  if (!orderId) return { sentCount: 0, matchedCount: 0 };
  const bookingStatus = String(orderObj.bookingStatus || orderObj.status || "pending").toLowerCase();
  if (bookingStatus !== "pending") return { sentCount: 0, matchedCount: 0 };
  const settings = getSettings();
  if (!isWhatsAppConfigured(settings)) return { sentCount: 0, matchedCount: 0 };
  const targets = findMatchingPartnersForOrderWhatsApp(orderObj);
  if (targets.length === 0) return { sentCount: 0, matchedCount: 0 };
  const nowMs = Date.now();
  if (sentOrderWhatsAppCache.size > 500) {
    for (const [k, ts] of sentOrderWhatsAppCache.entries()) {
      if (nowMs - ts > 3e5) sentOrderWhatsAppCache.delete(k);
    }
  }
  const appName = (settings.masterConfig?.appName || "SMART CHOICE").toUpperCase();
  const rawSvc = String(orderObj.rawServiceId || orderObj.serviceId || "order").trim();
  const svcLabel = String(orderObj.serviceLabel || formatWhatsAppServiceLabel(rawSvc)).toUpperCase();
  const orderCc = normalizeCountryIso(String(orderObj.countryCode || orderObj.regionCode || "AE")) || "AE";
  const currency = String(orderObj.currency || orderObj.currencyCode || getCountryCurrencyCode(orderCc));
  const amountVal = Number(orderObj.amount ?? orderObj.totalAmount ?? 0);
  const amountText = Number.isFinite(amountVal) && amountVal > 0 ? `${currency} ${amountVal.toFixed(2)}` : `Pending Quote (${currency})`;
  const customerName = String(orderObj.customerName || "Customer");
  const address = String(orderObj.customerAddress || orderObj.address || orderObj.pickup || orderObj.orderCity || orderCc);
  const summary = String(orderObj.summary || orderObj.vehicleLabel || "New Service Request");
  const paymentMethod = String(orderObj.paymentMethod || "Cash");
  const appUrl = String(process.env.APP_URL || "").trim();
  let sentCount = 0;
  let matchedCount = 0;
  for (const target of targets) {
    const digits = normalizeE164Digits(target.whatsappNumber);
    if (digits.length < 7) continue;
    const dedupeKey = `${digits}|${orderId}`;
    const lastSent = sentOrderWhatsAppCache.get(dedupeKey) ?? 0;
    if (nowMs - lastSent < 18e4) continue;
    sentOrderWhatsAppCache.set(dedupeKey, nowMs);
    matchedCount++;
    const msgLines = [
      `\u{1F514} *${appName}: New Order Alert!*`,
      `Order #: ${orderId}`,
      `Service: ${svcLabel}`,
      `Customer: ${customerName}`,
      `Details: ${summary}`,
      `Location: ${address}`,
      `Amount: ${amountText} (${paymentMethod})`,
      appUrl ? `Open app to accept: ${appUrl}` : "Open Partner App now to accept!"
    ];
    const bodyText = msgLines.join("\n");
    const templateOrderSummary = `#${orderId} \xB7 ${svcLabel} \xB7 Customer: ${customerName} \xB7 ${summary} \xB7 Location: ${address} \xB7 ${amountText} (${paymentMethod})`;
    const waRes = await sendWhatsAppOrderAlert(
      target.whatsappNumber,
      bodyText,
      [target.name || "Partner", templateOrderSummary],
      settings
    );
    if (waRes.ok) sentCount++;
    try {
      db.prepare(`
        INSERT INTO app_notifications (id, userId, role, title, message, kind, whatsappSent, whatsappMessageId, createdAt, readAt)
        VALUES (?, ?, 'partner', ?, ?, 'info', ?, ?, ?, NULL)
      `).run(
        `notif_wa_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        target.partnerId,
        `New Order #${orderId}`,
        bodyText,
        waRes.ok ? 1 : 0,
        waRes.messageId || null,
        (/* @__PURE__ */ new Date()).toISOString()
      );
    } catch {
    }
  }
  return { sentCount, matchedCount };
}
async function dispatchDeliveryRiderWhatsAppOffer(dispatchOrder, riderObj) {
  const orderId = String(dispatchOrder.id || "").trim();
  const riderId = String(riderObj?.id || dispatchOrder.offeredRiderId || dispatchOrder.assignedRiderId || "").trim();
  if (!orderId || !riderId) return;
  const settings = getSettings();
  if (!isWhatsAppConfigured(settings)) return;
  const resolvedContact = resolvePartnerWhatsAppContactServer(riderId);
  const targetPhone = String(
    riderObj?.whatsappNumber || resolvedContact?.whatsappNumber || riderObj?.mobile || dispatchOrder.assignedRiderMobile || ""
  ).trim();
  const digits = normalizeE164Digits(targetPhone);
  if (digits.length < 7) return;
  const nowMs = Date.now();
  const dedupeKey = `del|${digits}|${orderId}`;
  const lastSent = sentOrderWhatsAppCache.get(dedupeKey) ?? 0;
  if (nowMs - lastSent < 18e4) return;
  sentOrderWhatsAppCache.set(dedupeKey, nowMs);
  const appName = (settings.masterConfig?.appName || "SMART CHOICE").toUpperCase();
  const orderCc = normalizeCountryIso(String(dispatchOrder.countryCode || riderObj?.countryCode || "AE")) || "AE";
  const currency = getCountryCurrencyCode(orderCc);
  const fee = Number(dispatchOrder.deliveryCharge || 0);
  const feeText = `${currency} ${fee.toFixed(2)}`;
  const sourceSvc = String(dispatchOrder.sourceServiceId || "delivery").toUpperCase();
  const storeName = String(dispatchOrder.storeName || "Store");
  const customerAddress = String(dispatchOrder.customerAddress || orderCc);
  const customerName = String(dispatchOrder.customerName || "Customer");
  const paymentMethod = String(dispatchOrder.paymentMethod || "Cash");
  const distKm = Number(dispatchOrder.distanceKm || 0);
  const appUrl = String(process.env.APP_URL || "").trim();
  const bodyText = [
    `\u{1F6F5} *${appName}: New Delivery Order!*`,
    `Order #: ${orderId} (${sourceSvc})`,
    `Pickup: ${storeName}`,
    `Dropoff: ${customerAddress}`,
    `Customer: ${customerName}`,
    `Distance: ${distKm.toFixed(1)} KM \u2022 Fee: ${feeText} (${paymentMethod})`,
    appUrl ? `Open Delivery App to accept: ${appUrl}` : "Open Delivery App now to accept within 30s!"
  ].join("\n");
  const riderDisplayName = String(riderObj?.name || dispatchOrder.assignedRiderName || "Partner");
  const templateDeliverySummary = `#${orderId} (${sourceSvc}) \xB7 Pickup: ${storeName} \xB7 Dropoff: ${customerAddress} \xB7 Customer: ${customerName} \xB7 ${distKm.toFixed(1)} KM \xB7 Fee: ${feeText} (${paymentMethod})`;
  const waRes = await sendWhatsAppOrderAlert(
    targetPhone,
    bodyText,
    [riderDisplayName, templateDeliverySummary],
    settings
  );
  try {
    db.prepare(`
      INSERT INTO app_notifications (id, userId, role, title, message, kind, whatsappSent, whatsappMessageId, createdAt, readAt)
      VALUES (?, ?, 'delivery', ?, ?, 'info', ?, ?, ?, NULL)
    `).run(
      `notif_wa_del_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      riderId,
      `New Delivery #${orderId}`,
      bodyText,
      waRes.ok ? 1 : 0,
      waRes.messageId || null,
      (/* @__PURE__ */ new Date()).toISOString()
    );
  } catch {
  }
}
async function notifyDriverNewOrderOffAppAndLive(params) {
  const { driver, order, settings } = params;
  const driverId = String(order.driverId || driver?.id || "");
  const resolvedWaTarget = driverId ? resolvePartnerWhatsAppContactServer(driverId) : null;
  const driverWhatsapp = String(
    driver?.whatsappNumber || resolvedWaTarget?.whatsappNumber || driver?.phone || ""
  );
  const driverPhone = String(driver?.phone || driverWhatsapp || "");
  const orderCc = normalizeCountryIso(String(order.regionCode || order.countryCode || driver?.countryCode || "AE")) || "AE";
  const currency = getCountryCurrencyCode(orderCc);
  const appName = (settings.masterConfig?.appName || "SMART DRIVE").toUpperCase();
  const orderId = String(order.id);
  const pickup = String(order.pickup || "");
  const dropoff = String(order.dropoff || "");
  const distanceKm = Number(order.distanceKm || 0);
  const driverNet = Number(order.driverNet || 0);
  const totalAmount = Number(order.totalAmount || 0);
  const isCash = String(order.paymentMethod) === "cash";
  const payoutLine = isCash ? `Collect Cash ${totalAmount.toFixed(2)} ${currency}` : `Your Payout +${driverNet.toFixed(2)} ${currency}`;
  const alertTitle = "Naya Order Aaya Hai \u{1F514}";
  const smsBody = `${appName}: Naya Order Aaya Hai! #${orderId} (${order.vehicleLabel}) \u2022 Pickup: ${pickup} \u2022 Drop: ${dropoff} \u2022 ${distanceKm} KM \u2022 ${payoutLine}. Open app to Accept / Reject.`;
  const waDigits = normalizeE164Digits(driverWhatsapp);
  if (waDigits.length >= 7) {
    sentOrderWhatsAppCache.set(`${waDigits}|${orderId}`, Date.now());
  }
  const [waRes, smsRes] = await Promise.all([
    driverWhatsapp ? sendWhatsAppOrderAlert(
      driverWhatsapp,
      smsBody,
      [
        String(driver?.name || order.driverName || "Partner"),
        `#${orderId} (${String(order.vehicleLabel || "Ride")}) \xB7 Pickup: ${pickup} \xB7 Drop: ${dropoff} \xB7 ${distanceKm} KM \xB7 ${payoutLine}`
      ],
      settings
    ) : Promise.resolve({ ok: false, notConfigured: true, error: "No driver WhatsApp number" }),
    driverPhone ? sendTwilioSmsTextMessage(driverPhone, smsBody) : Promise.resolve({ ok: false, notConfigured: true, error: "No driver phone" })
  ]);
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const notifId = `notif_ord_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const appMessage = `Naya Order Aaya Hai! Order #${orderId} \u2022 Pickup: ${pickup} \u279C Drop: ${dropoff} (${distanceKm} KM) \u2022 ${payoutLine}`;
  if (driverId) {
    try {
      db.prepare(`
        INSERT INTO app_notifications (id, userId, role, title, message, kind, whatsappSent, whatsappMessageId, createdAt, readAt)
        VALUES (?, ?, 'driver', ?, ?, 'info', ?, ?, ?, NULL)
      `).run(
        notifId,
        driverId,
        alertTitle,
        appMessage,
        waRes.ok ? 1 : 0,
        "messageId" in waRes ? waRes.messageId || null : null,
        nowIso
      );
    } catch {
    }
  }
  const driverAlertStatus = {
    title: "Naya Order Aaya Hai",
    driverId,
    driverName: String(driver?.name || order.driverName || "Driver"),
    driverPhone: driverWhatsapp || driverPhone,
    whatsappSent: waRes.ok,
    whatsappNotConfigured: Boolean(waRes.notConfigured),
    smsSent: smsRes.ok,
    smsNotConfigured: Boolean(smsRes.notConfigured)
  };
  broadcastServerEvent("order:dispatched", {
    order: serializeOrderRow(order),
    driverId,
    alertTitle,
    alertMessage: appMessage,
    driverAlertStatus
  });
  mirrorSmartDriveOrderToServiceOrders(order, "created");
  void dispatchHighPriorityOrderPushToPartners({
    ...order,
    serviceId: "drive",
    rawServiceId: "drive",
    partnerId: driverId
  });
  return driverAlertStatus;
}
var UNIFIED_SERVER_TRACKING_STEPS = [
  "Order Placed",
  "Partner Assigned",
  "Partner On The Way",
  "Picked Up",
  "On Delivery",
  "Delivered / Completed"
];
function mapSmartDriveStatusToFinanceStage(statusRaw) {
  const s = String(statusRaw || "pending").toLowerCase();
  if (s === "cancelled") {
    return { flowStageIndex: 0, flowStageLabel: "Cancelled", bookingStatus: "cancelled" };
  }
  if (s === "completed" || s === "delivered") {
    return {
      flowStageIndex: 5,
      flowStageLabel: UNIFIED_SERVER_TRACKING_STEPS[5],
      bookingStatus: "completed"
    };
  }
  if (s === "on_delivery" || s === "in_transit") {
    return {
      flowStageIndex: 4,
      flowStageLabel: UNIFIED_SERVER_TRACKING_STEPS[4],
      bookingStatus: "in_progress"
    };
  }
  if (s === "picked_up" || s === "in_progress") {
    return {
      flowStageIndex: 3,
      flowStageLabel: UNIFIED_SERVER_TRACKING_STEPS[3],
      bookingStatus: "in_progress"
    };
  }
  if (s === "arrived" || s === "on_the_way") {
    return {
      flowStageIndex: 2,
      flowStageLabel: UNIFIED_SERVER_TRACKING_STEPS[2],
      bookingStatus: "in_progress"
    };
  }
  if (s === "accepted") {
    return {
      flowStageIndex: 1,
      flowStageLabel: UNIFIED_SERVER_TRACKING_STEPS[1],
      bookingStatus: "accepted"
    };
  }
  return {
    flowStageIndex: 0,
    flowStageLabel: UNIFIED_SERVER_TRACKING_STEPS[0],
    bookingStatus: "pending"
  };
}
function mirrorSmartDriveOrderToServiceOrders(orderRow, eventKind, extra) {
  try {
    const id = String(orderRow.id || "");
    if (!id) return;
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const createdAtIso = String(orderRow.createdAt || nowIso);
    const stage = mapSmartDriveStatusToFinanceStage(orderRow.status);
    const totalAmount = Number(orderRow.totalAmount || 0);
    const existingRow = db.prepare("SELECT recordJson FROM service_orders WHERE id = ?").get(id);
    let existingRecord = {};
    if (existingRow?.recordJson) {
      try {
        existingRecord = JSON.parse(existingRow.recordJson);
      } catch {
        existingRecord = {};
      }
    }
    const commPct = typeof existingRecord.commissionPct === "number" && Number.isFinite(existingRecord.commissionPct) ? Number(existingRecord.commissionPct) : Number(orderRow.adminCommissionPct || 18);
    const adminComm = typeof existingRecord.eatsCommissionAmount === "number" && Number.isFinite(existingRecord.eatsCommissionAmount) && existingRecord.commissionPct === commPct ? Number(existingRecord.eatsCommissionAmount) : Number(orderRow.adminCommission || Number((totalAmount * commPct / 100).toFixed(2)));
    const driverNet = Number((totalAmount - adminComm).toFixed(2));
    const payMethodRaw = String(
      extra?.collectedPaymentType || orderRow.paymentMethod || existingRecord.paymentMethod || "card"
    ).toLowerCase();
    const isCash = payMethodRaw === "cash" || payMethodRaw === "cod";
    const isCard = payMethodRaw === "card" || payMethodRaw === "apple_pay";
    const paymentMethod = isCash ? "Cash" : payMethodRaw === "wallet" || payMethodRaw === "online" ? "Wallet" : payMethodRaw === "apple_pay" ? "Apple Pay" : "Card";
    const collectedPaymentType = extra?.collectedPaymentType ? String(extra.collectedPaymentType).toUpperCase() : existingRecord.collectedPaymentType || (isCash ? "CASH" : isCard ? "CARD" : "ONLINE");
    let finalStageIndex = stage.flowStageIndex;
    let finalStageLabel = stage.flowStageLabel;
    if (typeof extra?.flowStageIndex === "number" && Number.isFinite(extra.flowStageIndex) && stage.bookingStatus !== "cancelled") {
      finalStageIndex = Math.max(0, Math.min(5, Math.round(extra.flowStageIndex)));
      finalStageLabel = UNIFIED_SERVER_TRACKING_STEPS[finalStageIndex] || stage.flowStageLabel;
    } else if (stage.bookingStatus === "in_progress" && typeof existingRecord.flowStageIndex === "number" && existingRecord.flowStageIndex >= 2 && existingRecord.flowStageIndex < 5) {
      finalStageIndex = Math.max(stage.flowStageIndex, existingRecord.flowStageIndex);
      finalStageLabel = UNIFIED_SERVER_TRACKING_STEPS[finalStageIndex] || stage.flowStageLabel;
    }
    const paymentClearStatus = extra?.paymentClearStatus || (stage.bookingStatus === "cancelled" ? "Refunded" : existingRecord.paymentClearStatus === "Clear" ? "Clear" : stage.bookingStatus === "completed" ? isCash ? "Pending Cash Settlement" : "Clear" : isCash ? "Pending" : "Clear");
    const regionIso = normalizeCountryIso(String(orderRow.regionCode || existingRecord.countryCode || "AE"));
    const financeOrder = {
      ...existingRecord,
      id,
      serviceId: "drive",
      rawServiceId: "drive",
      customerName: String(orderRow.customerName || existingRecord.customerName || "Customer"),
      customerAddress: `${String(orderRow.pickup || "")} \u2192 ${String(orderRow.dropoff || "")}`,
      partnerId: String(orderRow.driverId || existingRecord.partnerId || ""),
      partnerName: String(orderRow.driverName || existingRecord.partnerName || "Driver Partner"),
      summary: `${String(orderRow.vehicleLabel || "Ride")}: ${String(orderRow.pickup || "")} \u2192 ${String(orderRow.dropoff || "")} (${Number(orderRow.distanceKm || 0)} km)`,
      amount: totalAmount,
      paymentMethod,
      collectedPaymentType,
      paymentClearStatus,
      ...extra?.collectedByPartnerName || existingRecord.collectedByPartnerName || stage.bookingStatus === "completed" && orderRow.driverName ? {
        collectedByPartnerName: String(
          extra?.collectedByPartnerName || existingRecord.collectedByPartnerName || orderRow.driverName || "Driver Partner"
        )
      } : {},
      ...stage.bookingStatus === "completed" ? { paymentCollectedAtIso: existingRecord.paymentCollectedAtIso || nowIso } : {},
      advancePaidAmount: isCash ? 0 : totalAmount,
      remainingDueAmount: 0,
      platformCollectedByEats: !isCash,
      collectionMode: isCash ? "cash_in_hand" : "online_to_eats",
      commissionPct: commPct,
      eatsCommissionAmount: adminComm,
      partnerEarningAmount: driverNet,
      flowStageIndex: finalStageIndex,
      flowStageLabel: finalStageLabel,
      bookingStatus: finalStageIndex >= 5 ? "completed" : stage.bookingStatus,
      acceptedAt: stage.bookingStatus !== "pending" && stage.bookingStatus !== "cancelled" ? existingRecord.acceptedAt || nowIso : void 0,
      cancelledAt: stage.bookingStatus === "cancelled" ? existingRecord.cancelledAt || nowIso : void 0,
      payoutStatus: stage.bookingStatus === "cancelled" ? "Refunded" : stage.bookingStatus === "completed" ? isCash ? "Cash Udhaar Recorded" : "In Partner Wallet" : "Pending Escrow",
      countryCode: regionIso,
      orderCountry: getCountryDisplayName(regionIso),
      orderCity: extractCityFromText(String(orderRow.pickup || "")) || String(existingRecord.orderCity || ""),
      ...typeof orderRow.rating === "number" && orderRow.rating >= 1 && orderRow.rating <= 5 && (Boolean(orderRow.ratedAtIso) || typeof orderRow.reviewText === "string" && orderRow.reviewText.trim().length > 0) ? { customerRating: Math.round(Number(orderRow.rating)) } : typeof existingRecord.customerRating === "number" ? { customerRating: Number(existingRecord.customerRating) } : {},
      ...typeof orderRow.reviewText === "string" && orderRow.reviewText.trim() ? { customerReview: String(orderRow.reviewText).trim() } : typeof existingRecord.customerReview === "string" && existingRecord.customerReview.trim() ? { customerReview: String(existingRecord.customerReview).trim() } : {},
      ...typeof orderRow.ratedAtIso === "string" && orderRow.ratedAtIso.trim() ? { ratedAtIso: String(orderRow.ratedAtIso).trim() } : typeof existingRecord.ratedAtIso === "string" && existingRecord.ratedAtIso.trim() ? { ratedAtIso: String(existingRecord.ratedAtIso).trim() } : {},
      createdAt: String(existingRecord.createdAt || orderRow.startTime || "Just now"),
      createdAtIso
    };
    const meta = {
      kind: "drive_order",
      order: serializeOrderRow(orderRow)
    };
    db.prepare(`
      INSERT INTO service_orders (
        id, serviceId, rawServiceId, partnerId, partnerName, customerName,
        countryCode, bookingStatus, flowStageIndex, recordJson, metaJson, createdAtIso, updatedAtIso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        serviceId = excluded.serviceId,
        rawServiceId = excluded.rawServiceId,
        partnerId = excluded.partnerId,
        partnerName = excluded.partnerName,
        customerName = excluded.customerName,
        countryCode = excluded.countryCode,
        bookingStatus = excluded.bookingStatus,
        flowStageIndex = excluded.flowStageIndex,
        recordJson = excluded.recordJson,
        metaJson = excluded.metaJson,
        updatedAtIso = excluded.updatedAtIso
    `).run(
      id,
      "drive",
      "drive",
      financeOrder.partnerId,
      financeOrder.partnerName,
      financeOrder.customerName,
      financeOrder.countryCode,
      financeOrder.bookingStatus,
      financeOrder.flowStageIndex,
      JSON.stringify(financeOrder),
      JSON.stringify(meta),
      createdAtIso,
      nowIso
    );
    broadcastServerEvent(
      eventKind === "created" && !existingRow ? "service-order:created" : "service-order:updated",
      { order: financeOrder, meta }
    );
  } catch {
  }
}
function sanitizeSettingsForClient(settings, req) {
  const { pin: _omitPin, faceDescriptor: _omitFace, ...safeAdmin } = settings.masterAdmin;
  const masterConfig = mergeMasterConfig(settings.masterConfig);
  const { whatsappAccessToken: _omitWaToken, ...publicMasterConfig } = masterConfig;
  const fbCfg = getActiveFirebaseWebConfig(settings);
  const managers = (Array.isArray(settings.managers) ? settings.managers : []).map(
    (m) => {
      const { pin: _omitMgrPin, ...safeMgr } = m;
      return safeMgr;
    }
  );
  const isPreview = isPreviewRequest(req);
  const effectiveMode = getEffectiveOtpMode();
  const serviceRadiusKm = normalizeServiceRadiusMapServer(
    settings.serviceRadiusKm,
    masterConfig.driverSearchRadiusKm ?? 20
  );
  return {
    masterAdmin: { ...safeAdmin, faceLockoutUntil: 0, failedFaceAttempts: 0 },
    adminLastLogin: settings.masterAdmin.lastLogin || "Today \xB7 10:45 AM",
    companyContact: settings.companyContact,
    commissionPct: clampCommPct(settings.commissionPct, 18),
    vatPct: masterConfig.vatPct,
    serviceRadiusKm,
    masterConfig: {
      ...publicMasterConfig,
      // Keep WhatsApp secret token hidden on public bootstrap; edited safely via /api/admin/otp-settings
      whatsappAccessToken: ""
    },
    managers,
    otpGatewayStatus: {
      isPreviewEnv: isPreview,
      effectiveMode,
      whatsappConfigured: isWhatsAppConfigured(settings),
      whatsappBusinessNumber: masterConfig.whatsappBusinessNumber || "",
      smsConfigured: Boolean(fbCfg.apiKey) || isTwilioSmsConfigured(),
      firebaseConfigured: Boolean(fbCfg.apiKey && fbCfg.projectId)
    }
  };
}
function compareFaceDescriptors(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  let absDiff = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
    absDiff += Math.abs(a[i] - b[i]);
  }
  const cos = dot / (Math.sqrt(magA) * Math.sqrt(magB) + 1e-8);
  const meanDiff = absDiff / a.length;
  const score = cos * 0.7 + Math.max(0, 1 - meanDiff * 2.2) * 0.3;
  return score;
}
async function startServer() {
  const app = express();
  const adUploadsDir = path.resolve(process.cwd(), "uploads", "ads");
  fs.mkdirSync(adUploadsDir, { recursive: true });
  app.use("/uploads", express.static(path.resolve(process.cwd(), "uploads")));
  app.post(
    "/api/admin/upload-ad-media",
    express.raw({ type: () => true, limit: "50mb" }),
    (req, res) => {
      const buf = req.body;
      if (!Buffer.isBuffer(buf) || buf.length === 0) {
        return res.status(400).json({ error: "Empty media file." });
      }
      const rawMime = String(req.headers["content-type"] || req.query.mimeType || "").toLowerCase();
      const rawName = decodeURIComponent(String(req.headers["x-file-name"] || req.query.filename || "media"));
      const lowerName = rawName.toLowerCase();
      const isVideo = rawMime.startsWith("video/") || /\.(mp4|webm|mov|m4v|ogg|3gp)$/.test(lowerName);
      const isImage = rawMime.startsWith("image/") || /\.(jpg|jpeg|png|webp|gif|bmp|avif|heic|heif)$/.test(lowerName);
      if (!isVideo && !isImage) {
        return res.status(400).json({ error: "Only photo or video files are supported." });
      }
      let ext = ".jpg";
      if (isVideo) {
        if (rawMime.includes("webm") || lowerName.endsWith(".webm")) ext = ".webm";
        else if (rawMime.includes("quicktime") || lowerName.endsWith(".mov")) ext = ".mov";
        else if (rawMime.includes("ogg") || lowerName.endsWith(".ogg")) ext = ".ogg";
        else ext = ".mp4";
      } else {
        if (rawMime.includes("png") || lowerName.endsWith(".png")) ext = ".png";
        else if (rawMime.includes("webp") || lowerName.endsWith(".webp")) ext = ".webp";
        else if (rawMime.includes("gif") || lowerName.endsWith(".gif")) ext = ".gif";
        else ext = ".jpg";
      }
      const fileName = `ad_${Date.now()}_${crypto.randomBytes(4).toString("hex")}${ext}`;
      const targetPath = path.join(adUploadsDir, fileName);
      fs.writeFileSync(targetPath, buf);
      return res.json({
        ok: true,
        url: `/uploads/ads/${fileName}`,
        mediaType: isVideo ? "video" : "photo"
      });
    }
  );
  app.use(express.json({ limit: "15mb" }));
  const partnerDocChunksDir = path.resolve(process.cwd(), "uploads", "partner-docs", "chunks");
  const partnerDocFilesDir = path.resolve(process.cwd(), "uploads", "partner-docs", "files");
  fs.mkdirSync(partnerDocChunksDir, { recursive: true });
  fs.mkdirSync(partnerDocFilesDir, { recursive: true });
  const sanitizeUploadToken = (raw, fallback = "doc") => {
    const clean = String(raw || "").trim().replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 80);
    return clean || fallback;
  };
  const listUploadedChunkIndices = (chunkDir) => {
    if (!fs.existsSync(chunkDir)) return [];
    const entries = fs.readdirSync(chunkDir);
    const indices = [];
    for (const entry of entries) {
      const m = entry.match(/^(\d+)\.part$/);
      if (m) {
        indices.push(Number(m[1]));
      }
    }
    return indices.sort((a, b) => a - b);
  };
  app.post("/api/uploads/chunk", (req, res) => {
    const body = req.body || {};
    const uploadId = sanitizeUploadToken(body.uploadId, "");
    const chunkIndex = Number(body.chunkIndex);
    const totalChunks = Number(body.totalChunks);
    const dataBase64 = typeof body.dataBase64 === "string" ? body.dataBase64.trim() : "";
    if (!uploadId || !Number.isInteger(chunkIndex) || !Number.isInteger(totalChunks) || totalChunks < 1 || totalChunks > 256 || chunkIndex < 0 || chunkIndex >= totalChunks || !dataBase64) {
      return res.status(400).json({ ok: false, error: "Invalid upload chunk payload." });
    }
    const doneMarkerPath = path.join(partnerDocFilesDir, `${uploadId}.done.json`);
    if (fs.existsSync(doneMarkerPath)) {
      try {
        const done = JSON.parse(fs.readFileSync(doneMarkerPath, "utf8"));
        return res.json({
          ok: true,
          complete: true,
          uploadId,
          chunkIndex,
          totalChunks,
          uploadedChunks: Array.from({ length: totalChunks }, (_, i) => i),
          url: done.url,
          filePath: done.filePath
        });
      } catch {
      }
    }
    const chunkBuf = Buffer.from(dataBase64, "base64");
    if (chunkBuf.length === 0 || chunkBuf.length > 1024 * 1024) {
      return res.status(400).json({ ok: false, error: "Invalid chunk size." });
    }
    const chunkDir = path.join(partnerDocChunksDir, uploadId);
    fs.mkdirSync(chunkDir, { recursive: true });
    fs.writeFileSync(path.join(chunkDir, `${chunkIndex}.part`), chunkBuf);
    const metaPath = path.join(chunkDir, "meta.json");
    fs.writeFileSync(
      metaPath,
      JSON.stringify({
        uploadId,
        totalChunks,
        fileName: sanitizeUploadToken(body.fileName || "document.jpg", "document.jpg"),
        contentType: String(body.contentType || "image/jpeg"),
        partnerId: sanitizeUploadToken(body.partnerId || "partner", "partner"),
        serviceId: sanitizeUploadToken(body.serviceId || "drive", "drive"),
        docKey: sanitizeUploadToken(body.docKey || "document", "document"),
        updatedAt: (/* @__PURE__ */ new Date()).toISOString()
      })
    );
    const uploadedChunks = listUploadedChunkIndices(chunkDir);
    return res.json({
      ok: true,
      complete: false,
      uploadId,
      chunkIndex,
      totalChunks,
      uploadedChunks
    });
  });
  app.get("/api/uploads/status/:uploadId", (req, res) => {
    const uploadId = sanitizeUploadToken(req.params.uploadId, "");
    if (!uploadId) {
      return res.status(400).json({ ok: false, error: "Missing uploadId." });
    }
    const doneMarkerPath = path.join(partnerDocFilesDir, `${uploadId}.done.json`);
    if (fs.existsSync(doneMarkerPath)) {
      try {
        const done = JSON.parse(fs.readFileSync(doneMarkerPath, "utf8"));
        return res.json({
          ok: true,
          complete: true,
          uploadId,
          url: done.url,
          filePath: done.filePath,
          sizeBytes: done.sizeBytes,
          uploadedChunks: done.uploadedChunks || [],
          totalChunks: done.totalChunks || 1
        });
      } catch {
      }
    }
    const chunkDir = path.join(partnerDocChunksDir, uploadId);
    const uploadedChunks = listUploadedChunkIndices(chunkDir);
    let totalChunks = 0;
    const metaPath = path.join(chunkDir, "meta.json");
    if (fs.existsSync(metaPath)) {
      try {
        const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
        totalChunks = Number(meta.totalChunks || 0);
      } catch {
        totalChunks = 0;
      }
    }
    return res.json({
      ok: true,
      complete: false,
      uploadId,
      uploadedChunks,
      totalChunks
    });
  });
  app.post("/api/uploads/complete", (req, res) => {
    const body = req.body || {};
    const uploadId = sanitizeUploadToken(body.uploadId, "");
    const requestedTotal = Number(body.totalChunks || 0);
    if (!uploadId) {
      return res.status(400).json({ ok: false, error: "Missing uploadId." });
    }
    const doneMarkerPath = path.join(partnerDocFilesDir, `${uploadId}.done.json`);
    if (fs.existsSync(doneMarkerPath)) {
      try {
        const done = JSON.parse(fs.readFileSync(doneMarkerPath, "utf8"));
        return res.json({
          ok: true,
          uploadId,
          url: done.url,
          filePath: done.filePath,
          sizeBytes: done.sizeBytes
        });
      } catch {
      }
    }
    const chunkDir = path.join(partnerDocChunksDir, uploadId);
    if (!fs.existsSync(chunkDir)) {
      return res.status(404).json({ ok: false, error: "Upload session not found.", missingChunks: [] });
    }
    let meta = {};
    const metaPath = path.join(chunkDir, "meta.json");
    if (fs.existsSync(metaPath)) {
      try {
        meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
      } catch {
        meta = {};
      }
    }
    const totalChunks = requestedTotal || Number(meta.totalChunks || 0);
    if (!Number.isInteger(totalChunks) || totalChunks < 1) {
      return res.status(400).json({ ok: false, error: "Invalid totalChunks." });
    }
    const uploadedChunks = listUploadedChunkIndices(chunkDir);
    const missingChunks = [];
    for (let i = 0; i < totalChunks; i++) {
      if (!fs.existsSync(path.join(chunkDir, `${i}.part`))) {
        missingChunks.push(i);
      }
    }
    if (missingChunks.length > 0) {
      return res.status(409).json({
        ok: false,
        error: "Some chunks are missing; resume from uploadedChunks.",
        missingChunks,
        uploadedChunks
      });
    }
    const buffers = [];
    for (let i = 0; i < totalChunks; i++) {
      buffers.push(fs.readFileSync(path.join(chunkDir, `${i}.part`)));
    }
    const combined = Buffer.concat(buffers);
    if (combined.length === 0) {
      return res.status(400).json({ ok: false, error: "Empty assembled image." });
    }
    const serviceId = sanitizeUploadToken(body.serviceId || meta.serviceId || "drive", "drive");
    const partnerId = sanitizeUploadToken(body.partnerId || meta.partnerId || "partner", "partner");
    const docKey = sanitizeUploadToken(body.docKey || meta.docKey || "document", "document");
    const contentType = String(body.contentType || meta.contentType || "image/jpeg").toLowerCase();
    const ext = contentType.includes("png") ? ".png" : contentType.includes("webp") ? ".webp" : ".jpg";
    const outFileName = `${serviceId}_${partnerId}_${docKey}_${uploadId.slice(-10)}${ext}`;
    const outPath = path.join(partnerDocFilesDir, outFileName);
    fs.writeFileSync(outPath, combined);
    const url = `/uploads/partner-docs/files/${outFileName}`;
    const filePath = `partners/${partnerId}/${serviceId}/${docKey}${ext}`;
    const donePayload = {
      ok: true,
      url,
      filePath,
      sizeBytes: combined.length,
      totalChunks,
      uploadedChunks: Array.from({ length: totalChunks }, (_, i) => i),
      completedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    fs.writeFileSync(doneMarkerPath, JSON.stringify(donePayload));
    fs.rmSync(chunkDir, { recursive: true, force: true });
    return res.json(donePayload);
  });
  app.get("/api/uploads/files/:fileName", (req, res) => {
    const safeName = path.basename(String(req.params.fileName || ""));
    const targetPath = path.join(partnerDocFilesDir, safeName);
    if (!safeName || !fs.existsSync(targetPath)) {
      return res.status(404).json({ error: "Uploaded file not found." });
    }
    return res.sendFile(targetPath);
  });
  app.get("/api/events", (req, res) => {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.setHeader("Content-Encoding", "identity");
    res.flushHeaders?.();
    res.write('event: connected\ndata: {"ok":true}\n\n');
    sseClients.add(res);
    const keepAlive = setInterval(() => {
      try {
        res.write(": keepalive\n\n");
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(res);
      }
    }, 25e3);
    req.on("close", () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });
  app.get("/api/push/vapid-public-key", (_req, res) => {
    try {
      const keys = ensurePushVapidKeys();
      res.json({ ok: true, publicKey: keys.publicKey });
    } catch (err) {
      res.status(500).json({ ok: false, error: String(err || "Failed to get VAPID key") });
    }
  });
  app.post("/api/push/subscribe", (req, res) => {
    const body = req.body;
    const sub = body?.subscription;
    const endpoint = String(sub?.endpoint || "").trim();
    if (!sub || !endpoint) {
      res.status(400).json({ ok: false, error: "Valid PushSubscription endpoint is required." });
      return;
    }
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const aliases = Array.isArray(body.partnerAliases) ? Array.from(new Set(body.partnerAliases.map((x) => String(x || "").trim()).filter(Boolean))) : [];
    const normalizedSvc = body.serviceId ? normalizeServiceKeyServer(String(body.serviceId)) : "";
    const normalizedCc = body.countryCode ? normalizeCountryIso(String(body.countryCode)) : "AE";
    db.prepare(`
      INSERT INTO push_subscriptions (
        endpoint, partnerId, partnerAliasesJson, partnerUid, serviceId, countryCode,
        vehicleType, city, lat, lng, isOnline, approvalStatus, soundEnabled,
        subscriptionJson, userAgent, updatedAtIso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(endpoint) DO UPDATE SET
        partnerId = COALESCE(excluded.partnerId, push_subscriptions.partnerId),
        partnerAliasesJson = excluded.partnerAliasesJson,
        partnerUid = COALESCE(excluded.partnerUid, push_subscriptions.partnerUid),
        serviceId = COALESCE(excluded.serviceId, push_subscriptions.serviceId),
        countryCode = excluded.countryCode,
        vehicleType = COALESCE(excluded.vehicleType, push_subscriptions.vehicleType),
        city = COALESCE(excluded.city, push_subscriptions.city),
        lat = COALESCE(excluded.lat, push_subscriptions.lat),
        lng = COALESCE(excluded.lng, push_subscriptions.lng),
        isOnline = excluded.isOnline,
        approvalStatus = excluded.approvalStatus,
        soundEnabled = excluded.soundEnabled,
        subscriptionJson = excluded.subscriptionJson,
        userAgent = excluded.userAgent,
        updatedAtIso = excluded.updatedAtIso
    `).run(
      endpoint,
      body.partnerId ? String(body.partnerId).trim() : null,
      JSON.stringify(aliases),
      body.partnerUid ? String(body.partnerUid).trim() : null,
      normalizedSvc || null,
      normalizedCc,
      body.vehicleType ? String(body.vehicleType).trim() : null,
      body.city ? String(body.city).trim() : null,
      typeof body.lat === "number" && Number.isFinite(body.lat) ? body.lat : null,
      typeof body.lng === "number" && Number.isFinite(body.lng) ? body.lng : null,
      body.isOnline === false ? 0 : 1,
      String(body.approvalStatus || "approved").toLowerCase(),
      body.soundEnabled === false ? 0 : 1,
      JSON.stringify(sub),
      String(req.headers["user-agent"] || "").slice(0, 240),
      nowIso
    );
    res.json({ ok: true, endpoint });
  });
  app.post("/api/push/unsubscribe", (req, res) => {
    const body = req.body;
    const endpoint = String(body?.endpoint || "").trim();
    const partnerId = String(body?.partnerId || "").trim();
    if (endpoint) {
      db.prepare("UPDATE push_subscriptions SET isOnline = 0, updatedAtIso = ? WHERE endpoint = ?").run(
        (/* @__PURE__ */ new Date()).toISOString(),
        endpoint
      );
    } else if (partnerId) {
      db.prepare("UPDATE push_subscriptions SET isOnline = 0, updatedAtIso = ? WHERE partnerId = ? OR partnerUid = ?").run(
        (/* @__PURE__ */ new Date()).toISOString(),
        partnerId,
        partnerId
      );
    }
    res.json({ ok: true });
  });
  app.post("/api/push/notify-order", async (req, res) => {
    const body = req.body;
    if (!body?.order || !body.order.id) {
      res.status(400).json({ ok: false, error: "order with id is required." });
      return;
    }
    const result = await dispatchHighPriorityOrderPushToPartners(body.order);
    res.json({ ok: true, ...result });
  });
  app.post("/api/push/test", async (req, res) => {
    const body = req.body;
    const delayMs = Math.max(0, Math.min(15e3, Number(body?.delayMs || 0)));
    const endpoint = String(body?.endpoint || "").trim();
    const partnerId = String(body?.partnerId || "").trim();
    let rows = [];
    if (endpoint) {
      rows = db.prepare("SELECT * FROM push_subscriptions WHERE endpoint = ?").all(endpoint);
    } else if (partnerId) {
      rows = db.prepare("SELECT * FROM push_subscriptions WHERE partnerId = ? OR partnerUid = ?").all(partnerId, partnerId);
    }
    if (rows.length === 0) {
      res.status(404).json({ ok: false, error: "No active Web Push subscription found for this device." });
      return;
    }
    const sendTest = async () => {
      const testId = `TEST-${Date.now().toString().slice(-5)}`;
      const payload = {
        type: "NEW_ORDER_PUSH",
        isTest: true,
        orderId: testId,
        serviceId: rows[0]?.serviceId || "drive",
        title: body?.title || "\u{1F514} Test Lock-Screen Order Alert!",
        body: body?.bodyText || `#${testId} \xB7 High-Priority Push Working! Screen off / phone locked test alert with sound.`,
        soundEnabled: true,
        soundUrl: "/assets/iphone_bell.wav",
        topic: `test-${testId}`,
        url: "/?partnerPushTest=1",
        timestamp: Date.now()
      };
      return Promise.all(rows.map((r) => sendHighPriorityWebPushToRow(r, payload)));
    };
    if (delayMs > 0) {
      setTimeout(() => {
        void sendTest();
      }, delayMs);
      res.json({ ok: true, scheduledInMs: delayMs, targetCount: rows.length });
      return;
    }
    const results = await sendTest();
    res.json({ ok: true, sentCount: results.filter((r) => r.ok).length, targetCount: rows.length });
  });
  app.get("/api/bootstrap", (req, res) => {
    const users = db.prepare("SELECT * FROM users ORDER BY createdAt DESC").all();
    const formattedUsers = users.map((u) => ({
      ...u,
      isOnline: Boolean(u.isOnline)
    }));
    const orders = db.prepare("SELECT * FROM orders ORDER BY createdAt DESC").all().map((o) => serializeOrderRow(o));
    const chats = db.prepare("SELECT * FROM chats ORDER BY createdAt ASC").all();
    const customerWithdraws = db.prepare("SELECT * FROM wallet_transactions WHERE roleScope = 'customer' ORDER BY createdAt DESC").all().map((t) => ({ ...t, isPositive: Boolean(t.isPositive) }));
    const driverTransactions = db.prepare("SELECT * FROM wallet_transactions WHERE roleScope = 'driver' ORDER BY createdAt DESC").all().map((t) => ({ ...t, isPositive: Boolean(t.isPositive) }));
    const savedCards = db.prepare("SELECT * FROM saved_cards").all().map((c) => ({ ...c, isDefault: Boolean(c.isDefault) }));
    const appNotifications = db.prepare("SELECT * FROM app_notifications ORDER BY createdAt DESC LIMIT 100").all().map((n) => ({ ...n, whatsappSent: Boolean(n.whatsappSent) }));
    const refundRequests = db.prepare("SELECT * FROM refund_requests ORDER BY createdAt DESC").all().map((r) => ({ ...r, whatsappSent: Boolean(r.whatsappSent) }));
    const globalAutoTransactions = db.prepare("SELECT * FROM global_auto_transactions ORDER BY createdAt DESC").all();
    const settings = sanitizeSettingsForClient(getSettings(), req);
    syncVehiclesTable(settings.masterConfig, settings.commissionPct);
    const vehicles = db.prepare("SELECT * FROM vehicles ORDER BY sortOrder ASC").all().map((v) => ({ ...v, active: Boolean(v.active) }));
    res.json({
      users: formattedUsers,
      orders,
      chats,
      customerWithdraws,
      driverTransactions,
      savedCards,
      appNotifications,
      refundRequests,
      globalAutoTransactions,
      vehicles,
      ...settings
    });
  });
  app.get("/api/vehicles", (_req, res) => {
    const settings = getSettings();
    const mc = mergeMasterConfig(settings.masterConfig);
    syncVehiclesTable(mc, clampCommPct(settings.commissionPct, 18));
    const rows = db.prepare("SELECT * FROM vehicles ORDER BY sortOrder ASC").all();
    const allOrders = db.prepare("SELECT * FROM orders").all();
    const allDrivers = db.prepare("SELECT id, vehicleType FROM users WHERE role = 'driver'").all();
    const vehicles = rows.map((v) => {
      const vid = String(v.id);
      const vOrders = allOrders.filter((o) => String(o.vehicleType) === vid);
      const completedOrders = vOrders.filter((o) => String(o.status) === "completed");
      return {
        ...v,
        active: Boolean(v.active),
        driversCount: allDrivers.filter((d) => String(d.vehicleType) === vid).length,
        ordersCount: vOrders.length,
        completedCount: completedOrders.length,
        grossRevenueAed: Number(
          vOrders.reduce((s, o) => s + Number(o.totalAmount || 0), 0).toFixed(2)
        ),
        adminCommissionAed: Number(
          vOrders.reduce((s, o) => s + Number(o.adminCommission || 0), 0).toFixed(2)
        ),
        driverEarningsAed: Number(
          vOrders.reduce((s, o) => s + Number(o.driverNet || 0), 0).toFixed(2)
        )
      };
    });
    res.json({ ok: true, vehicles });
  });
  const GMP_SOLUTION_ID = "gmp_mcp_codeassist_v1_aistudio";
  function getGoogleMapsApiKey() {
    return (process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || "").trim();
  }
  function isGoogleQuotaError(status, body) {
    if (status === 429) return true;
    const errStatus = String(body?.error?.status || body?.status || "").toUpperCase();
    if (errStatus === "RESOURCE_EXHAUSTED" || errStatus === "OVER_QUERY_LIMIT") return true;
    const msg = String(body?.error?.message || "").toLowerCase();
    return msg.includes("quota") || msg.includes("rate limit") || msg.includes("exceeded");
  }
  function decodeEncodedPolyline(encoded) {
    if (!encoded) return [];
    const points = [];
    let index = 0;
    let lat = 0;
    let lng = 0;
    while (index < encoded.length) {
      let shift = 0;
      let result = 0;
      let b;
      do {
        b = encoded.charCodeAt(index++) - 63;
        result |= (b & 31) << shift;
        shift += 5;
      } while (b >= 32 && index < encoded.length);
      const dlat = result & 1 ? ~(result >> 1) : result >> 1;
      lat += dlat;
      shift = 0;
      result = 0;
      do {
        b = encoded.charCodeAt(index++) - 63;
        result |= (b & 31) << shift;
        shift += 5;
      } while (b >= 32 && index < encoded.length);
      const dlng = result & 1 ? ~(result >> 1) : result >> 1;
      lng += dlng;
      points.push({ lat: lat / 1e5, lng: lng / 1e5 });
    }
    return points;
  }
  function parseGoogleDurationSeconds(raw) {
    if (!raw) return 0;
    const num = Number(String(raw).replace(/s$/i, ""));
    return Number.isFinite(num) && num > 0 ? num : 0;
  }
  async function googleForwardGeocode(text, regionCode, apiKey) {
    const q = String(text || "").trim();
    if (!q || !apiKey) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5e3);
    try {
      const url = new URL(`https://geocode.googleapis.com/v4/geocode/address/${encodeURIComponent(q)}`);
      url.searchParams.set("languageCode", "en");
      if (regionCode && /^[a-z]{2}$/i.test(regionCode.trim())) {
        url.searchParams.set("regionCode", regionCode.trim().toLowerCase());
      }
      const res = await fetch(url.toString(), {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": apiKey,
          "X-Goog-FieldMask": "results.placeId,results.location,results.formattedAddress",
          "X-Goog-Maps-Solution-ID": GMP_SOLUTION_ID
        },
        signal: controller.signal
      });
      const data = await res.json().catch(() => ({}));
      if (isGoogleQuotaError(res.status, data)) {
        return { lat: 0, lng: 0, address: q, quotaExceeded: true };
      }
      if (!res.ok) return null;
      const top = data.results?.[0];
      const lat = top?.location?.latitude;
      const lng = top?.location?.longitude;
      if (typeof lat !== "number" || typeof lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng)) {
        return null;
      }
      return {
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        address: String(top?.formattedAddress || q).trim(),
        placeId: top?.placeId
      };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
  async function googleReverseGeocode(lat, lng, apiKey, languageCode) {
    if (!apiKey) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5e3);
    try {
      const url = new URL("https://geocode.googleapis.com/v4/geocode/location");
      url.searchParams.set("location.latitude", String(lat));
      url.searchParams.set("location.longitude", String(lng));
      url.searchParams.set(
        "languageCode",
        languageCode && /^[a-z]{2}/i.test(languageCode) ? languageCode.slice(0, 2).toLowerCase() : "en"
      );
      const res = await fetch(url.toString(), {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": apiKey,
          "X-Goog-FieldMask": "results.placeId,results.formattedAddress,results.addressComponents",
          "X-Goog-Maps-Solution-ID": GMP_SOLUTION_ID
        },
        signal: controller.signal
      });
      const data = await res.json().catch(() => ({}));
      if (isGoogleQuotaError(res.status, data)) {
        return { address: "", quotaExceeded: true };
      }
      if (!res.ok) return null;
      const top = data.results?.[0];
      if (!top) return null;
      const comps = Array.isArray(top.addressComponents) ? top.addressComponents : [];
      const countryComp = comps.find((c) => c.types?.includes("country"));
      const shortAddr = String(top.formattedAddress || "").trim();
      if (!shortAddr) return null;
      return {
        address: shortAddr,
        ...countryComp?.shortText ? { countryCode: String(countryComp.shortText).toUpperCase() } : {}
      };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
  async function nominatimGeocode(query, regionCode) {
    const q = String(query || "").trim();
    if (q.length < 2) return [];
    const safeRegion = regionCode && /^[a-z]{2}$/i.test(regionCode.trim()) ? regionCode.trim().toLowerCase() : "";
    const fetchBatch = async (withCountry) => {
      const params = new URLSearchParams({
        format: "jsonv2",
        q,
        limit: "6",
        addressdetails: "1"
      });
      if (withCountry && safeRegion) {
        params.set("countrycodes", safeRegion);
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4e3);
      try {
        const res = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
          headers: {
            "User-Agent": "SmartChoiceSuperApp/1.0 (maps@smartchoice.local)",
            "Accept-Language": "en"
          },
          signal: controller.signal
        });
        if (!res.ok) return [];
        const rows = await res.json();
        if (!Array.isArray(rows)) return [];
        return rows.map((r) => {
          const lat = Number(r.lat);
          const lng = Number(r.lon);
          const fullText = String(r.display_name || r.name || "").trim();
          if (!Number.isFinite(lat) || !Number.isFinite(lng) || !fullText) return null;
          const parts = fullText.split(",").map((s) => s.trim()).filter(Boolean);
          const title = r.name && r.name.trim() || parts[0] || fullText;
          const subtitle = parts.slice(1, 4).join(", ");
          return {
            title,
            subtitle,
            fullText: parts.slice(0, 4).join(", "),
            lat: Number(lat.toFixed(6)),
            lng: Number(lng.toFixed(6))
          };
        }).filter((x) => Boolean(x));
      } catch {
        return [];
      } finally {
        clearTimeout(timer);
      }
    };
    const scoped = await fetchBatch(true);
    if (scoped.length > 0 || !safeRegion) return scoped;
    return fetchBatch(false);
  }
  async function nominatimReverse(lat, lng) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4e3);
    try {
      const params = new URLSearchParams({
        format: "jsonv2",
        lat: String(lat),
        lon: String(lng),
        addressdetails: "1"
      });
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?${params.toString()}`, {
        headers: {
          "User-Agent": "SmartChoiceSuperApp/1.0 (maps@smartchoice.local)",
          "Accept-Language": "en"
        },
        signal: controller.signal
      });
      if (!res.ok) return null;
      const data = await res.json();
      const a = data.address;
      const parts = [a?.road, a?.suburb || a?.neighbourhood, a?.city || a?.town || a?.state].filter((v) => Boolean(v && v.trim())).slice(0, 3);
      const shortAddr = parts.length > 0 ? parts.join(", ") : (data.display_name || "").split(",").slice(0, 3).join(",").trim();
      if (!shortAddr) return null;
      return {
        address: shortAddr,
        ...a?.country_code ? { countryCode: String(a.country_code).trim().toUpperCase() } : {}
      };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
  async function computeOsrmRoute(pickupCoords, dropoffCoords) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const url = `https://router.project-osrm.org/route/v1/driving/${pickupCoords.lng},${pickupCoords.lat};${dropoffCoords.lng},${dropoffCoords.lat}?overview=full&geometries=geojson`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) return null;
      const data = await res.json();
      const route = data.routes?.[0];
      const coords = route?.geometry?.coordinates;
      if (!route || !Array.isArray(coords) || coords.length < 2) return null;
      const distanceMeters = Math.max(100, Math.round(Number(route.distance || 0)));
      const distanceKm = Math.max(0.5, Number((distanceMeters / 1e3).toFixed(1)));
      const durationMins = Math.max(2, Math.round(Number(route.duration || 120) / 60));
      const routePath = coords.map(([lng, lat]) => ({
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6))
      }));
      return { distanceMeters, distanceKm, durationMins, routePath };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
  async function resolvePlaceWithFallback(text, regionCode, apiKey) {
    const trimmed = String(text || "").trim();
    if (trimmed) {
      const known = matchKnownPlaces(trimmed, regionCode, 1)[0];
      if (known) return { coords: { lat: known.lat, lng: known.lng } };
      if (apiKey) {
        const g = await googleForwardGeocode(trimmed, regionCode, apiKey);
        if (g?.quotaExceeded) {
          const nom2 = await nominatimGeocode(trimmed, regionCode);
          return {
            coords: nom2[0] ? { lat: nom2[0].lat, lng: nom2[0].lng } : resolvePlaceCoords(trimmed),
            quotaExceeded: true
          };
        }
        if (g && (g.lat !== 0 || g.lng !== 0)) {
          return { coords: { lat: g.lat, lng: g.lng } };
        }
      }
      const nom = await nominatimGeocode(trimmed, regionCode);
      if (nom[0]) return { coords: { lat: nom[0].lat, lng: nom[0].lng } };
    }
    return { coords: resolvePlaceCoords(trimmed) };
  }
  async function callGoogleComputeRoutes(pickupCoords, dropoffCoords, apiKey) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    try {
      const res = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": apiKey,
          "X-Goog-FieldMask": "routes.distanceMeters,routes.duration,routes.staticDuration,routes.polyline.encodedPolyline,routes.viewport",
          "X-Goog-Maps-Solution-ID": GMP_SOLUTION_ID
        },
        body: JSON.stringify({
          origin: {
            location: {
              latLng: { latitude: pickupCoords.lat, longitude: pickupCoords.lng }
            }
          },
          destination: {
            location: {
              latLng: { latitude: dropoffCoords.lat, longitude: dropoffCoords.lng }
            }
          },
          travelMode: "DRIVE",
          routingPreference: "TRAFFIC_AWARE",
          computeAlternativeRoutes: false,
          units: "METRIC",
          languageCode: "en-US"
        }),
        signal: controller.signal
      });
      const data = await res.json().catch(() => ({}));
      if (isGoogleQuotaError(res.status, data)) {
        return { quotaExceeded: true };
      }
      const route = data.routes?.[0];
      if (!res.ok || !route) return null;
      const distanceMeters = Math.max(100, Math.round(Number(route.distanceMeters || 0)));
      const distanceKm = Math.max(0.5, Number((distanceMeters / 1e3).toFixed(1)));
      const durationSec = parseGoogleDurationSeconds(route.duration);
      const staticSec = parseGoogleDurationSeconds(route.staticDuration) || durationSec;
      const durationMins = Math.max(2, Math.round((durationSec || 120) / 60));
      const staticDurationMins = Math.max(2, Math.round((staticSec || 120) / 60));
      const trafficDelayMins = Math.max(0, durationMins - staticDurationMins);
      const encodedPolyline = route.polyline?.encodedPolyline || "";
      const routePath = decodeEncodedPolyline(encodedPolyline);
      return {
        quotaExceeded: false,
        distanceMeters,
        distanceKm,
        durationMins,
        staticDurationMins,
        trafficDelayMins,
        encodedPolyline,
        routePath: routePath.length >= 2 ? routePath : [pickupCoords, dropoffCoords],
        viewport: route.viewport
      };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
  async function computeGoogleMapsRoute(pickup, dropoff, regionCode, explicitPickupCoords, explicitDropoffCoords) {
    const apiKey = getGoogleMapsApiKey();
    let quotaExceeded = false;
    let resolvedP;
    if (explicitPickupCoords && Number.isFinite(explicitPickupCoords.lat) && Number.isFinite(explicitPickupCoords.lng)) {
      resolvedP = explicitPickupCoords;
    } else {
      const r = await resolvePlaceWithFallback(pickup, regionCode, apiKey);
      resolvedP = r.coords;
      if (r.quotaExceeded) quotaExceeded = true;
    }
    let resolvedD;
    if (explicitDropoffCoords && Number.isFinite(explicitDropoffCoords.lat) && Number.isFinite(explicitDropoffCoords.lng)) {
      resolvedD = explicitDropoffCoords;
    } else {
      const r = await resolvePlaceWithFallback(dropoff, regionCode, apiKey);
      resolvedD = r.coords;
      if (r.quotaExceeded) quotaExceeded = true;
    }
    if (apiKey && !quotaExceeded) {
      const gRoute = await callGoogleComputeRoutes(resolvedP, resolvedD, apiKey);
      if (gRoute?.quotaExceeded) {
        quotaExceeded = true;
      } else if (gRoute) {
        return {
          ok: true,
          source: "google_routes_api_v2",
          quotaExceeded: false,
          distanceMeters: gRoute.distanceMeters,
          distanceKm: gRoute.distanceKm,
          distanceText: `${gRoute.distanceKm} km`,
          durationMins: gRoute.durationMins,
          durationText: `${gRoute.durationMins} min`,
          staticDurationMins: gRoute.staticDurationMins,
          trafficDelayMins: gRoute.trafficDelayMins,
          trafficSummary: gRoute.trafficDelayMins > 2 ? `Live Google Traffic (+${gRoute.trafficDelayMins} min delay)` : "Google Maps live traffic route",
          encodedPolyline: gRoute.encodedPolyline,
          routePath: gRoute.routePath,
          viewport: gRoute.viewport,
          pickupCoords: resolvedP,
          dropoffCoords: resolvedD
        };
      }
    }
    const osrm = await computeOsrmRoute(resolvedP, resolvedD);
    if (osrm) {
      return {
        ok: true,
        source: "osm_osrm_free_route",
        quotaExceeded,
        distanceMeters: osrm.distanceMeters,
        distanceKm: osrm.distanceKm,
        distanceText: `${osrm.distanceKm} km`,
        durationMins: osrm.durationMins,
        durationText: `${osrm.durationMins} min`,
        staticDurationMins: osrm.durationMins,
        trafficDelayMins: 0,
        trafficSummary: quotaExceeded ? "Fallback route (Google quota reached)" : "Live road route",
        encodedPolyline: "",
        routePath: osrm.routePath,
        viewport: void 0,
        pickupCoords: resolvedP,
        dropoffCoords: resolvedD
      };
    }
    const est = estimateRouteFromCoords(resolvedP, resolvedD, pickup, dropoff);
    return {
      ok: true,
      source: "coordinate_pin_route",
      quotaExceeded,
      distanceMeters: Math.round(est.distanceKm * 1e3),
      distanceKm: est.distanceKm,
      distanceText: `${est.distanceKm} km`,
      durationMins: est.durationMins,
      durationText: `${est.durationMins} min`,
      staticDurationMins: est.durationMins,
      trafficDelayMins: 0,
      trafficSummary: "Calculated from Pickup & Drop-off map pins",
      encodedPolyline: "",
      routePath: est.routePath,
      viewport: void 0,
      pickupCoords: est.pickupCoords,
      dropoffCoords: est.dropoffCoords
    };
  }
  app.get("/api/config/maps", (_req, res) => {
    const apiKey = getGoogleMapsApiKey();
    if (apiKey) {
      res.json({ apiKey, provider: "google_maps" });
    } else {
      res.json({ apiKey: "osm-free", provider: "openstreetmap" });
    }
  });
  app.get("/api/config/auth", (req, res) => {
    const settings = getSettings();
    const firebaseWebConfig = getActiveFirebaseWebConfig(settings);
    res.json({
      firebaseWebConfig,
      whatsappConfigured: isWhatsAppConfigured(settings),
      effectiveMode: getEffectiveOtpMode()
    });
  });
  app.post("/api/maps/route", async (req, res) => {
    const { pickup, dropoff, regionCode, pickupCoords, dropoffCoords } = req.body;
    const hasCoords = Boolean(
      pickupCoords && dropoffCoords && Number.isFinite(pickupCoords.lat) && Number.isFinite(pickupCoords.lng) && Number.isFinite(dropoffCoords.lat) && Number.isFinite(dropoffCoords.lng)
    );
    if (!hasCoords && (!pickup?.trim() || !dropoff?.trim())) {
      res.status(400).json({ error: "pickup and dropoff are required" });
      return;
    }
    try {
      const result = await computeGoogleMapsRoute(
        (pickup || "").trim(),
        (dropoff || "").trim(),
        regionCode,
        pickupCoords,
        dropoffCoords
      );
      if (result.quotaExceeded) {
        res.status(429).json(result);
        return;
      }
      res.json(result);
    } catch {
      const fallbackP = pickupCoords || resolvePlaceCoords(pickup || "");
      const fallbackD = dropoffCoords || resolvePlaceCoords(dropoff || "");
      const est = estimateRouteFromCoords(fallbackP, fallbackD, pickup || "", dropoff || "");
      res.json({
        ok: true,
        source: "coordinate_pin_route",
        quotaExceeded: false,
        distanceKm: est.distanceKm,
        durationMins: est.durationMins,
        trafficSummary: "Calculated from Pickup & Drop-off map pins",
        routePath: est.routePath,
        pickupCoords: est.pickupCoords,
        dropoffCoords: est.dropoffCoords
      });
    }
  });
  app.post("/api/maps/reverse-geocode", async (req, res) => {
    const { lat, lng, languageCode } = req.body;
    if (typeof lat !== "number" || typeof lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      res.status(400).json({ error: "Valid lat and lng are required." });
      return;
    }
    const apiKey = getGoogleMapsApiKey();
    let quotaExceeded = false;
    if (apiKey) {
      const g = await googleReverseGeocode(lat, lng, apiKey, languageCode);
      if (g?.quotaExceeded) {
        quotaExceeded = true;
      } else if (g && g.address) {
        res.json({
          ok: true,
          address: g.address,
          ...g.countryCode ? { countryCode: g.countryCode } : {},
          lat,
          lng,
          quotaExceeded: false,
          source: "google_geocoding_v4"
        });
        return;
      }
    }
    const osm = await nominatimReverse(lat, lng);
    if (osm) {
      res.status(quotaExceeded ? 429 : 200).json({
        ok: true,
        address: osm.address,
        ...osm.countryCode ? { countryCode: osm.countryCode } : {},
        lat,
        lng,
        quotaExceeded,
        source: "osm_nominatim_reverse"
      });
      return;
    }
    res.status(quotaExceeded ? 429 : 200).json({
      ok: true,
      address: describeCoordsNearby(lat, lng),
      lat,
      lng,
      quotaExceeded,
      source: "coordinate_pin"
    });
  });
  app.post("/api/maps/autocomplete", async (req, res) => {
    const { input, regionCode, languageCode, sessionToken } = req.body;
    const q = String(input || "").trim();
    const safeRegion = regionCode && /^[a-z]{2}$/i.test(regionCode.trim()) ? regionCode.trim().toLowerCase() : "ae";
    const localMatches = matchKnownPlaces(q, safeRegion, 10).map((p) => ({
      id: `local:${p.name}`,
      title: p.name.split(",")[0],
      subtitle: p.name.includes(",") ? p.name.split(",").slice(1).join(",").trim() : p.name,
      fullText: p.name,
      lat: p.lat,
      lng: p.lng,
      source: "preset"
    }));
    if (q.length < 2) {
      res.json({ ok: true, suggestions: localMatches, quotaExceeded: false });
      return;
    }
    const apiKey = getGoogleMapsApiKey();
    let quotaExceeded = false;
    if (apiKey) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5e3);
      try {
        const gRes = await fetch("https://places.googleapis.com/v1/places:autocomplete", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": apiKey,
            "X-Goog-FieldMask": "suggestions.placePrediction.placeId,suggestions.placePrediction.text.text,suggestions.placePrediction.structuredFormat",
            "X-Goog-Maps-Solution-ID": GMP_SOLUTION_ID
          },
          body: JSON.stringify({
            input: q,
            regionCode: safeRegion,
            includedRegionCodes: [safeRegion],
            ...languageCode && /^[a-z]{2}/i.test(languageCode) ? { languageCode: languageCode.slice(0, 2).toLowerCase() } : { languageCode: "en" },
            ...sessionToken ? { sessionToken } : {}
          }),
          signal: controller.signal
        });
        const gData = await gRes.json().catch(() => ({}));
        if (isGoogleQuotaError(gRes.status, gData)) {
          quotaExceeded = true;
        } else if (gRes.ok && Array.isArray(gData.suggestions)) {
          const gSuggestions = gData.suggestions.map((s) => s.placePrediction).filter((p) => Boolean(p && p.placeId && (p.text?.text || p.structuredFormat?.mainText?.text))).map((p) => {
            const fullText = String(p.text?.text || p.structuredFormat?.mainText?.text || "");
            const title = String(p.structuredFormat?.mainText?.text || fullText.split(",")[0] || fullText);
            const subtitle = String(p.structuredFormat?.secondaryText?.text || "");
            return {
              id: `google:${p.placeId}`,
              placeId: p.placeId,
              title,
              subtitle,
              fullText,
              source: "google_places_new"
            };
          });
          const seen = new Set(gSuggestions.map((s) => s.fullText.toLowerCase()));
          const combined2 = [
            ...gSuggestions,
            ...localMatches.filter((l) => !seen.has(l.fullText.toLowerCase()))
          ].slice(0, 10);
          res.json({ ok: true, suggestions: combined2, quotaExceeded: false });
          return;
        }
      } catch {
      } finally {
        clearTimeout(timer);
      }
    }
    const osmMatches = await nominatimGeocode(q, safeRegion);
    const osmSuggestions = osmMatches.map((m, i) => ({
      id: `osm:${i}:${m.lat},${m.lng}`,
      title: m.title,
      subtitle: m.subtitle,
      fullText: m.fullText,
      lat: m.lat,
      lng: m.lng,
      source: "osm_nominatim"
    }));
    const seenTexts = new Set(localMatches.map((s) => s.fullText.toLowerCase()));
    const combined = [
      ...localMatches,
      ...osmSuggestions.filter((m) => !seenTexts.has(m.fullText.toLowerCase()))
    ].slice(0, 10);
    res.status(quotaExceeded ? 429 : 200).json({
      ok: true,
      suggestions: combined,
      quotaExceeded
    });
  });
  app.post("/api/maps/place-details", async (req, res) => {
    const { placeId, address, regionCode, languageCode, sessionToken } = req.body;
    const safeRegion = regionCode && /^[a-z]{2}$/i.test(regionCode.trim()) ? regionCode.trim().toLowerCase() : "ae";
    const text = String(address || "").trim();
    const apiKey = getGoogleMapsApiKey();
    let quotaExceeded = false;
    if (apiKey && placeId && !placeId.startsWith("local:") && !placeId.startsWith("osm:")) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5e3);
      try {
        const cleanPlaceId = placeId.replace(/^google:/, "").replace(/^places\//, "");
        const url = new URL(`https://places.googleapis.com/v1/places/${encodeURIComponent(cleanPlaceId)}`);
        url.searchParams.set(
          "languageCode",
          languageCode && /^[a-z]{2}/i.test(languageCode) ? languageCode.slice(0, 2).toLowerCase() : "en"
        );
        url.searchParams.set("regionCode", safeRegion);
        if (sessionToken) url.searchParams.set("sessionToken", sessionToken);
        const gRes = await fetch(url.toString(), {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": apiKey,
            "X-Goog-FieldMask": "id,displayName,formattedAddress,location",
            "X-Goog-Maps-Solution-ID": GMP_SOLUTION_ID
          },
          signal: controller.signal
        });
        const gData = await gRes.json().catch(() => ({}));
        if (isGoogleQuotaError(gRes.status, gData)) {
          quotaExceeded = true;
        } else if (gRes.ok && typeof gData.location?.latitude === "number" && typeof gData.location?.longitude === "number") {
          res.json({
            ok: true,
            address: gData.formattedAddress || gData.displayName?.text || text || "Selected Place",
            lat: Number(gData.location.latitude.toFixed(6)),
            lng: Number(gData.location.longitude.toFixed(6)),
            quotaExceeded: false,
            source: "google_places_details_new"
          });
          return;
        }
      } catch {
      } finally {
        clearTimeout(timer);
      }
    }
    if (text) {
      const known = matchKnownPlaces(text, safeRegion, 1)[0];
      if (known) {
        res.json({
          ok: true,
          address: known.name,
          lat: known.lat,
          lng: known.lng,
          quotaExceeded,
          source: "preset_directory"
        });
        return;
      }
      if (apiKey && !quotaExceeded) {
        const g = await googleForwardGeocode(text, safeRegion, apiKey);
        if (g?.quotaExceeded) {
          quotaExceeded = true;
        } else if (g && (g.lat !== 0 || g.lng !== 0)) {
          res.json({
            ok: true,
            address: g.address || text,
            lat: g.lat,
            lng: g.lng,
            quotaExceeded: false,
            source: "google_geocoding_v4"
          });
          return;
        }
      }
      const osm = await nominatimGeocode(text, safeRegion);
      if (osm[0]) {
        res.status(quotaExceeded ? 429 : 200).json({
          ok: true,
          address: osm[0].fullText || text,
          lat: osm[0].lat,
          lng: osm[0].lng,
          quotaExceeded,
          source: "osm_nominatim_geocode"
        });
        return;
      }
    }
    const fallbackCoords = resolvePlaceCoords(text || "Dubai");
    res.status(quotaExceeded ? 429 : 200).json({
      ok: true,
      address: text || "Selected Location",
      lat: fallbackCoords.lat,
      lng: fallbackCoords.lng,
      quotaExceeded,
      source: "local_fallback"
    });
  });
  app.post("/api/auth/send-otp", (_req, res) => {
    res.json({
      ok: true,
      mode: "live",
      channel: "firebase_sms",
      message: "Use Firebase Phone Authentication (signInWithPhoneNumber) on client."
    });
  });
  app.post("/api/auth/check-otp", async (req, res) => {
    const { phone, firebaseIdToken } = req.body;
    if (!phone || !firebaseIdToken) {
      res.status(400).json({ error: "Verified Firebase Phone OTP token and mobile number are required." });
      return;
    }
    const settings = getSettings();
    const fbCheck = await verifyFirebaseIdTokenOnServer(firebaseIdToken, phone, settings);
    if (!fbCheck.ok) {
      res.status(401).json({ error: fbCheck.error || "Firebase Phone OTP verification failed." });
      return;
    }
    res.json({
      ok: true,
      verified: true,
      channel: "firebase_sms",
      phoneNumber: fbCheck.phoneNumber,
      uid: fbCheck.uid
    });
  });
  app.post("/api/auth/verify-otp", async (req, res) => {
    const { phone, firebaseIdToken, role, countryCode, language, referralCode } = req.body;
    if (!phone || phone.replace(/\D/g, "").length < 6) {
      res.status(400).json({ error: "Valid mobile number is required." });
      return;
    }
    if (!firebaseIdToken) {
      res.status(401).json({ error: "Firebase Phone OTP verification token is required." });
      return;
    }
    const settings = getSettings();
    const fbCheck = await verifyFirebaseIdTokenOnServer(firebaseIdToken, phone, settings);
    if (!fbCheck.ok) {
      res.status(401).json({ error: fbCheck.error || "Firebase Phone OTP verification failed." });
      return;
    }
    const verifiedPhone = fbCheck.phoneNumber || phone.trim();
    const digits = verifiedPhone.replace(/\D/g, "").slice(-7);
    let user = db.prepare("SELECT * FROM users WHERE role = ?").all(role).find(
      (u) => String(u.phone).replace(/\D/g, "").endsWith(digits)
    );
    let referralReward = { applied: false };
    if (!user) {
      const targetCountry = countryCode || "ae";
      const initialCoords = resolveCityCoordinates("", targetCountry);
      const id = `u_${role === "driver" ? "drv" : "cust"}_${Date.now()}`;
      const welcomeBonusAed = Math.max(0, Number(settings.masterConfig?.welcomeBonusAed ?? 50));
      const defaultName = role === "driver" ? `Driver ${verifiedPhone.slice(-4)}` : `Customer ${verifiedPhone.slice(-4)}`;
      const myReferralCode = generateReferralCodeForUser(id, defaultName);
      db.prepare(`
        INSERT INTO users (
          id, role, name, phone, email, photo, countryCode, city, language,
          vehicleType, vehicleLabel, plateNumber, approvalStatus, isOnline,
          walletBalance, bonusBalance, todayEarning, weekEarning, completedTrips,
          tripBonusProgress, cashInHand, cardTotal, cashTotal, walletTotal, rating, currentLat, currentLng, referralCode, createdAt
        ) VALUES (
          @id, @role, @name, @phone, '', @photo, @countryCode, '', @language,
          @vehicleType, @vehicleLabel, @plateNumber, 'approved', 1,
          0, @bonusBalance, 0, 0, 0, 0, 0, 0, 0, 0, 5.0, @currentLat, @currentLng, @referralCode, @createdAt
        )
      `).run({
        id,
        role,
        name: defaultName,
        phone: verifiedPhone,
        photo: role === "driver" ? IMAGES.driverAvatar : IMAGES.customerAvatar,
        countryCode: targetCountry,
        language: language || "en",
        vehicleType: role === "driver" ? "bike" : null,
        vehicleLabel: role === "driver" ? "Motorbike Express" : null,
        plateNumber: role === "driver" ? "UAE NEW" : null,
        bonusBalance: welcomeBonusAed,
        currentLat: initialCoords.lat,
        currentLng: initialCoords.lng,
        referralCode: myReferralCode,
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      });
      referralReward = applyCompanyReferralBonus(id, referralCode);
      user = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
    }
    if (user && (language || !user.countryCode && countryCode)) {
      db.prepare(
        "UPDATE users SET countryCode = CASE WHEN COALESCE(countryCode, '') = '' THEN COALESCE(?, countryCode) ELSE countryCode END, language = COALESCE(?, language) WHERE id = ?"
      ).run(
        countryCode || null,
        language || null,
        user.id
      );
      user = db.prepare("SELECT * FROM users WHERE id = ?").get(user.id);
    }
    res.json({
      ok: true,
      verifiedVia: "firebase_sms",
      referralReward,
      user: { ...user, isOnline: Boolean(user.isOnline) }
    });
  });
  app.post("/api/auth/verify-google", async (req, res) => {
    const { firebaseIdToken, role, countryCode, language, referralCode } = req.body;
    if (!firebaseIdToken) {
      res.status(400).json({ error: "Firebase Google ID token is required." });
      return;
    }
    const settings = getSettings();
    const gCheck = await verifyFirebaseGoogleIdTokenOnServer(firebaseIdToken, settings);
    if (!gCheck.ok || !gCheck.email) {
      res.status(401).json({ error: gCheck.error || "Google authentication verification failed." });
      return;
    }
    const targetRole = role === "driver" ? "driver" : "customer";
    const cleanEmail = gCheck.email.trim().toLowerCase();
    let user = db.prepare("SELECT * FROM users WHERE role = ?").all(targetRole).find((u) => String(u.email || "").trim().toLowerCase() === cleanEmail);
    let referralReward = { applied: false };
    if (!user) {
      const targetCountry = countryCode || "ae";
      const initialCoords = resolveCityCoordinates("", targetCountry);
      const id = `u_${targetRole === "driver" ? "drv" : "cust"}_${Date.now()}`;
      const welcomeBonusAed = Math.max(0, Number(settings.masterConfig?.welcomeBonusAed ?? 50));
      const fallbackName = gCheck.displayName?.trim() || cleanEmail.split("@")[0] || "SMART DRIVE User";
      const myReferralCode = generateReferralCodeForUser(id, fallbackName);
      db.prepare(`
        INSERT INTO users (
          id, role, name, phone, email, photo, countryCode, city, language,
          vehicleType, vehicleLabel, plateNumber, approvalStatus, isOnline,
          walletBalance, bonusBalance, todayEarning, weekEarning, completedTrips,
          tripBonusProgress, cashInHand, cardTotal, cashTotal, walletTotal, rating, currentLat, currentLng, referralCode, createdAt
        ) VALUES (
          @id, @role, @name, '', @email, @photo, @countryCode, '', @language,
          @vehicleType, @vehicleLabel, @plateNumber, 'pending', 0,
          0, @bonusBalance, 0, 0, 0, 0, 0, 0, 0, 0, 5.0, @currentLat, @currentLng, @referralCode, @createdAt
        )
      `).run({
        id,
        role: targetRole,
        name: fallbackName,
        email: gCheck.email.trim(),
        photo: gCheck.photoUrl || (targetRole === "driver" ? IMAGES.driverAvatar : IMAGES.customerAvatar),
        countryCode: targetCountry,
        language: language || "en",
        vehicleType: targetRole === "driver" ? "bike" : null,
        vehicleLabel: targetRole === "driver" ? "Motorbike Express" : null,
        plateNumber: targetRole === "driver" ? "UAE NEW" : null,
        bonusBalance: welcomeBonusAed,
        currentLat: initialCoords.lat,
        currentLng: initialCoords.lng,
        referralCode: myReferralCode,
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      });
      referralReward = applyCompanyReferralBonus(id, referralCode);
      user = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
      broadcastServerEvent(targetRole === "customer" ? "customer:registered" : "partner:registered", {
        user: { ...user, isOnline: Boolean(user.isOnline) }
      });
    } else if (language || !user.countryCode && countryCode) {
      db.prepare(
        "UPDATE users SET countryCode = CASE WHEN COALESCE(countryCode, '') = '' THEN COALESCE(?, countryCode) ELSE countryCode END, language = COALESCE(?, language) WHERE id = ?"
      ).run(
        countryCode || null,
        language || null,
        user.id
      );
      user = db.prepare("SELECT * FROM users WHERE id = ?").get(user.id);
    }
    const userApprovalStatus = String(user.approvalStatus || "pending");
    res.json({
      ok: true,
      verifiedVia: "firebase_google",
      pendingApproval: userApprovalStatus !== "approved",
      approvalStatus: userApprovalStatus,
      referralReward,
      user: { ...user, isOnline: Boolean(user.isOnline) }
    });
  });
  app.get("/api/referrals/lookup/:code", (req, res) => {
    const cleanCode = String(req.params.code || "").trim().toUpperCase();
    if (!cleanCode) {
      res.status(404).json({ ok: false, error: "Referral code missing." });
      return;
    }
    const referrer = db.prepare("SELECT id, name, role, photo, referralCode FROM users WHERE UPPER(COALESCE(referralCode, '')) = ? OR UPPER(id) = ?").get(cleanCode, cleanCode);
    if (!referrer) {
      res.status(404).json({ ok: false, error: "Referral link not found." });
      return;
    }
    const settings = getSettings();
    const isPartnerReferrer = referrer.role === "driver";
    const customerReferralBonusAed = Math.max(
      0,
      Number(
        settings.masterConfig?.customerReferralBonusAed ?? settings.masterConfig?.referralBonusAed ?? settings.masterConfig?.welcomeBonusAed ?? 25
      )
    );
    const partnerReferralBonusAed = Math.max(
      0,
      Number(
        settings.masterConfig?.partnerReferralBonusAed ?? settings.masterConfig?.referralBonusAed ?? 60
      )
    );
    const referralBonusAed = isPartnerReferrer ? partnerReferralBonusAed : customerReferralBonusAed;
    res.json({
      ok: true,
      referrer: {
        id: referrer.id,
        name: referrer.name,
        role: referrer.role,
        photo: referrer.photo,
        referralCode: referrer.referralCode
      },
      referralBonusAed,
      customerReferralBonusAed,
      partnerReferralBonusAed
    });
  });
  app.post("/api/referrals/join", (req, res) => {
    const { name, phone, email, role, countryCode, language, referralCode } = req.body;
    const cleanName = String(name || "").trim();
    const cleanPhone = String(phone || "").trim();
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanCode = String(referralCode || "").trim().toUpperCase();
    const targetRole = role === "driver" ? "driver" : "customer";
    if (!cleanName) {
      res.status(400).json({ error: "Full name is required to join SMART DRIVE." });
      return;
    }
    if (!cleanPhone && !cleanEmail) {
      res.status(400).json({ error: "Please enter your Phone Number or Email to join." });
      return;
    }
    const phoneDigits = cleanPhone.replace(/\D/g, "").slice(-7);
    const allUsers = db.prepare("SELECT * FROM users").all();
    const existing = allUsers.find((u) => {
      if (cleanEmail && String(u.email || "").trim().toLowerCase() === cleanEmail) return true;
      if (phoneDigits.length >= 6 && String(u.phone || "").replace(/\D/g, "").endsWith(phoneDigits)) return true;
      return false;
    });
    if (existing) {
      res.json({
        ok: true,
        alreadyExists: true,
        referralReward: { applied: false },
        user: { ...existing, isOnline: Boolean(existing.isOnline) }
      });
      return;
    }
    const settings = getSettings();
    const targetCountry = countryCode || "ae";
    const initialCoords = resolveCityCoordinates("", targetCountry);
    const id = `u_${targetRole === "driver" ? "drv" : "cust"}_${Date.now()}`;
    const welcomeBonusAed = Math.max(0, Number(settings.masterConfig?.welcomeBonusAed ?? 50));
    const myReferralCode = generateReferralCodeForUser(id, cleanName);
    db.prepare(`
      INSERT INTO users (
        id, role, name, phone, email, photo, countryCode, city, language,
        vehicleType, vehicleLabel, plateNumber, approvalStatus, isOnline,
        walletBalance, bonusBalance, todayEarning, weekEarning, completedTrips,
        tripBonusProgress, cashInHand, cardTotal, cashTotal, walletTotal, rating, currentLat, currentLng, referralCode, createdAt
      ) VALUES (
        @id, @role, @name, @phone, @email, @photo, @countryCode, '', @language,
        @vehicleType, @vehicleLabel, @plateNumber, 'approved', 1,
        0, @bonusBalance, 0, 0, 0, 0, 0, 0, 0, 0, 5.0, @currentLat, @currentLng, @referralCode, @createdAt
      )
    `).run({
      id,
      role: targetRole,
      name: cleanName,
      phone: cleanPhone,
      email: cleanEmail,
      photo: targetRole === "driver" ? IMAGES.driverAvatar : IMAGES.customerAvatar,
      countryCode: targetCountry,
      language: language || "en",
      vehicleType: targetRole === "driver" ? "bike" : null,
      vehicleLabel: targetRole === "driver" ? "Motorbike Express" : null,
      plateNumber: targetRole === "driver" ? "UAE NEW" : null,
      bonusBalance: welcomeBonusAed,
      currentLat: initialCoords.lat,
      currentLng: initialCoords.lng,
      referralCode: myReferralCode,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    });
    const referralReward = applyCompanyReferralBonus(id, cleanCode);
    const created = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
    if (created && targetRole === "customer") {
      const custIso = normalizeCountryIso(String(created.countryCode || targetCountry));
      broadcastServerEvent("customer:registered", {
        customer: {
          id,
          name: cleanName,
          mobile: cleanPhone,
          phone: cleanPhone,
          email: cleanEmail,
          photoUrl: String(created.photo || ""),
          countryCode: custIso,
          customerCountry: getCountryDisplayName(custIso),
          customerCountryCode: getCountryDialCode(custIso),
          city: String(created.city || ""),
          language: String(created.language || language || "en"),
          walletBalance: Number(created.walletBalance || 0),
          bonusBalance: Number(created.bonusBalance || 0),
          referralCode: String(created.referralCode || myReferralCode),
          approvalStatus: String(created.approvalStatus || "approved"),
          source: "smartdrive_referral",
          createdAt: String(created.createdAt || (/* @__PURE__ */ new Date()).toISOString())
        }
      });
    }
    res.json({
      ok: true,
      alreadyExists: false,
      referralReward,
      user: { ...created, isOnline: Boolean(created.isOnline) }
    });
  });
  app.get("/api/referrals/events", (_req, res) => {
    try {
      const rows = db.prepare("SELECT * FROM referral_events ORDER BY createdAtIso DESC LIMIT 500").all();
      res.json({ ok: true, events: rows });
    } catch {
      res.json({ ok: true, events: [] });
    }
  });
  app.post("/api/referrals/events", (req, res) => {
    const body = req.body;
    const id = String(body.id || `ref-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
    const action = body.action === "JOIN" ? "JOIN" : "SEND";
    const senderRole = body.senderRole === "partner" ? "partner" : "customer";
    const senderName = String(body.senderName || "Smart Choice Member").trim();
    const senderReferralCode = String(body.senderReferralCode || "SC-REF").trim().toUpperCase();
    const channel = String(body.channel || (action === "SEND" ? "Link Share" : "Referral Join"));
    const status = String(body.status || (action === "SEND" ? "Sent / Pending Join" : "Joined"));
    const createdAtIso = String(body.createdAtIso || (/* @__PURE__ */ new Date()).toISOString());
    try {
      db.prepare(`
        INSERT OR REPLACE INTO referral_events (
          id, action, senderId, senderRole, senderName, senderPhone, senderEmail, senderCountryCode,
          senderReferralCode, referralLink, channel, joinerId, joinerRole, joinerName, joinerPhone,
          joinerEmail, joinerCountryCode, senderRewardAmount, joinerRewardAmount, currencyCode, status, createdAtIso
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        action,
        body.senderId ? String(body.senderId) : null,
        senderRole,
        senderName,
        body.senderPhone ? String(body.senderPhone) : null,
        body.senderEmail ? String(body.senderEmail) : null,
        body.senderCountryCode ? String(body.senderCountryCode) : null,
        senderReferralCode,
        body.referralLink ? String(body.referralLink) : null,
        channel,
        body.joinerId ? String(body.joinerId) : null,
        body.joinerRole ? String(body.joinerRole) : null,
        body.joinerName ? String(body.joinerName) : null,
        body.joinerPhone ? String(body.joinerPhone) : null,
        body.joinerEmail ? String(body.joinerEmail) : null,
        body.joinerCountryCode ? String(body.joinerCountryCode) : null,
        Number(body.senderRewardAmount || 0),
        Number(body.joinerRewardAmount || 0),
        body.currencyCode ? String(body.currencyCode) : null,
        status,
        createdAtIso
      );
      res.json({ ok: true, id });
    } catch {
      res.status(500).json({ ok: false, error: "Failed to log referral event" });
    }
  });
  app.post("/api/auth/register", async (req, res) => {
    const body = req.body;
    const settings = getSettings();
    const authMethod = body.authMethod === "gmail" || !body.phone?.trim() && Boolean(body.email?.trim()) ? "gmail" : "mobile";
    const cleanName = (body.name || "").trim();
    const cleanPhone = (body.phone || "").trim();
    const cleanEmail = (body.email || "").trim();
    const cleanCity = (body.city || "").trim();
    if (!cleanName) {
      res.status(400).json({ error: "Full name is required." });
      return;
    }
    if (authMethod === "mobile") {
      if (!cleanPhone || cleanPhone.replace(/\D/g, "").length < 6) {
        res.status(400).json({ error: "Valid mobile number is required." });
        return;
      }
      if (!body.firebaseIdToken) {
        res.status(401).json({ error: "Firebase Phone OTP verification is required before creating an account." });
        return;
      }
      const fbCheck = await verifyFirebaseIdTokenOnServer(body.firebaseIdToken, cleanPhone, settings);
      if (!fbCheck.ok) {
        res.status(401).json({ error: fbCheck.error || "Firebase Phone OTP token invalid or expired." });
        return;
      }
    } else {
      if (!cleanEmail || !cleanEmail.includes("@")) {
        res.status(400).json({ error: "Valid Gmail / email address is required." });
        return;
      }
    }
    if (!body.facePhoto) {
      res.status(400).json({ error: "Face photo upload is required before creating an account." });
      return;
    }
    if (body.role === "driver" && !body.vehicleType) {
      res.status(400).json({ error: "Vehicle Type selection is mandatory for Driver signup." });
      return;
    }
    if (body.role === "driver" && (!body.plateNumber || !body.platePhoto)) {
      res.status(400).json({ error: "Vehicle Plate Number and Plate Photo are mandatory for Driver signup." });
      return;
    }
    const welcomeBonusAed = Math.max(0, Number(settings.masterConfig?.welcomeBonusAed ?? 50));
    const id = `u_${body.role === "driver" ? "drv" : "cust"}_${Date.now()}`;
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const isCustomerRole = body.role === "customer";
    const approvalStatus = isCustomerRole ? "approved" : "pending";
    const photo = body.facePhoto || (body.role === "driver" ? IMAGES.driverAvatar : IMAGES.customerAvatar);
    const myReferralCode = generateReferralCodeForUser(id, cleanName);
    const initialCoords = resolveCityCoordinates(cleanCity, body.countryCode || "ae");
    db.prepare(`
      INSERT INTO users (
        id, role, name, phone, email, photo, countryCode, city, language,
        vehicleType, vehicleLabel, plateNumber, platePhoto, emiratesIdFront, emiratesIdBack,
        licensePhoto, vehicleRegPhoto, vehiclePhoto, approvalStatus, autoVerified, autoVerifyCheckedAt, approvedAt, isOnline,
        walletBalance, bonusBalance, todayEarning, weekEarning, completedTrips,
        tripBonusProgress, cashInHand, cardTotal, cashTotal, walletTotal, rating, currentLat, currentLng, referralCode, createdAt
      ) VALUES (
        @id, @role, @name, @phone, @email, @photo, @countryCode, @city, @language,
        @vehicleType, @vehicleLabel, @plateNumber, @platePhoto, @emiratesIdFront, @emiratesIdBack,
        @licensePhoto, @vehicleRegPhoto, @vehiclePhoto, @approvalStatus, @autoVerified, @autoVerifyCheckedAt, @approvedAt, @isOnline,
        @walletBalance, @bonusBalance, 0, 0, 0, 0, 0, 0, 0, 0, 5.0, @currentLat, @currentLng, @referralCode, @createdAt
      )
    `).run({
      id,
      role: body.role,
      name: cleanName,
      phone: authMethod === "mobile" ? cleanPhone : cleanPhone || "",
      email: authMethod === "gmail" ? cleanEmail : cleanEmail || "",
      photo,
      countryCode: body.countryCode || "ae",
      city: cleanCity,
      language: body.language || "en",
      vehicleType: body.vehicleType || null,
      vehicleLabel: body.vehicleLabel || null,
      plateNumber: body.plateNumber || "PENDING-PLATE",
      platePhoto: body.platePhoto || null,
      emiratesIdFront: body.emiratesIdFront || null,
      emiratesIdBack: body.emiratesIdBack || null,
      licensePhoto: body.licensePhoto || null,
      vehicleRegPhoto: body.vehicleRegPhoto || null,
      vehiclePhoto: body.vehiclePhoto || null,
      approvalStatus,
      autoVerified: isCustomerRole ? 1 : 0,
      autoVerifyCheckedAt: isCustomerRole ? nowIso : null,
      approvedAt: isCustomerRole ? nowIso : null,
      isOnline: isCustomerRole ? 1 : 0,
      walletBalance: 0,
      bonusBalance: welcomeBonusAed,
      currentLat: initialCoords.lat,
      currentLng: initialCoords.lng,
      referralCode: myReferralCode,
      createdAt: nowIso
    });
    db.prepare(`
      INSERT INTO wallet_transactions (id, userId, roleScope, txType, title, subtitle, amountAed, amountText, status, bank, iban, orderId, iconName, isPositive, createdAt)
      VALUES (?, ?, ?, 'Bonus', ?, ?, ?, ?, ?, 'SMART DRIVE', 'Wallet', NULL, 'card_giftcard', 1, ?)
    `).run(
      `tx_welcome_${Date.now()}`,
      id,
      body.role,
      body.role === "driver" ? `Welcome Driver Bonus (${welcomeBonusAed} AED)` : `Welcome Join Bonus (${welcomeBonusAed} AED)`,
      "New Account Signup Reward",
      welcomeBonusAed,
      `+ ${welcomeBonusAed.toFixed(2)} AED`,
      isCustomerRole ? "Paid" : "Unlocks on Approval",
      nowIso
    );
    const referralReward = applyCompanyReferralBonus(id, body.referralCode);
    const created = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
    if (body.role === "driver") {
      const regCreatedAt = String(created.createdAt || (/* @__PURE__ */ new Date()).toISOString());
      const regPayload = {
        id,
        serviceId: "drive",
        originalServiceId: "drive",
        name: cleanName,
        mobile: String(created.phone || cleanPhone),
        email: String(created.email || cleanEmail),
        countryCode: String(created.countryCode || "ae").toUpperCase(),
        dialCode: "+971",
        currency: "AED",
        photoUrl: photo,
        approvalStatus: "pending",
        createdAt: regCreatedAt,
        registrationProfile: {
          email: cleanEmail,
          countryCode: String(created.countryCode || "ae").toUpperCase(),
          countryName: String(created.countryCode || "AE").toUpperCase(),
          city: cleanCity,
          area: "",
          mapPin: { lat: initialCoords.lat, lng: initialCoords.lng },
          otpVerified: true,
          idNumber: "",
          idExpiryDate: "",
          idFrontPhoto: { url: body.emiratesIdFront || "", filePath: "" },
          idBackPhoto: { url: body.emiratesIdBack || "", filePath: "" },
          bankDetails: { bankName: "", accountHolderName: cleanName, accountNumber: "", iban: "" },
          driveDetails: {
            vehicleType: body.vehicleType || "car",
            carModel: body.vehicleLabel || "",
            plateNumber: body.plateNumber || "",
            drivingLicenseNumber: ""
          }
        }
      };
      try {
        db.prepare(`
          INSERT OR REPLACE INTO partner_registrations (
            id, serviceId, originalServiceId, name, phone, email, countryCode, city, area,
            photoUrl, approvalStatus, rejectReason, moreDocsRequestNote, recordJson, createdAtIso, updatedAtIso
          ) VALUES (?, 'drive', 'drive', ?, ?, ?, ?, ?, '', ?, 'pending', NULL, NULL, ?, ?, ?)
        `).run(
          id,
          cleanName,
          String(created.phone || cleanPhone),
          String(created.email || cleanEmail),
          String(created.countryCode || "AE").toUpperCase(),
          cleanCity,
          photo,
          JSON.stringify(regPayload),
          regCreatedAt,
          regCreatedAt
        );
        broadcastServerEvent("partner:registered", { partner: regPayload });
      } catch {
      }
    }
    if (body.role === "customer" && created) {
      const custIso = normalizeCountryIso(String(created.countryCode || body.countryCode || "ae"));
      broadcastServerEvent("customer:registered", {
        customer: {
          id,
          name: cleanName,
          mobile: String(created.phone || cleanPhone),
          phone: String(created.phone || cleanPhone),
          email: String(created.email || cleanEmail),
          photoUrl: photo,
          countryCode: custIso,
          customerCountry: getCountryDisplayName(custIso),
          customerCountryCode: getCountryDialCode(custIso),
          city: cleanCity,
          language: String(created.language || "en"),
          walletBalance: Number(created.walletBalance || 0),
          bonusBalance: Number(created.bonusBalance || 0),
          referralCode: String(created.referralCode || myReferralCode),
          approvalStatus,
          otpVerified: authMethod === "mobile" ? true : Boolean(body.otpVerified),
          source: "smartdrive",
          ...body.emiratesIdFront ? { idFrontPhoto: { url: body.emiratesIdFront, filePath: "emirates_id_front.jpg" } } : {},
          ...body.emiratesIdBack ? { idBackPhoto: { url: body.emiratesIdBack, filePath: "emirates_id_back.jpg" } } : {},
          ...body.licensePhoto ? { drivingLicenseOrVisaPhoto: { url: body.licensePhoto, filePath: "license.jpg" } } : {},
          createdAt: String(created.createdAt || (/* @__PURE__ */ new Date()).toISOString())
        }
      });
    }
    res.json({ ok: true, referralReward, user: { ...created, isOnline: Boolean(created.isOnline) } });
  });
  const hashPartnerSecret = (password) => {
    const salt = crypto.randomBytes(16).toString("hex");
    const derived = crypto.scryptSync(password, salt, 64).toString("hex");
    return `${salt}:${derived}`;
  };
  const verifyPartnerSecret = (password, stored) => {
    const parts = stored.split(":");
    if (parts.length !== 2) return false;
    const [salt, expectedHex] = parts;
    if (!salt || !expectedHex) return false;
    try {
      const actualBuf = crypto.scryptSync(password, salt, 64);
      const expectedBuf = Buffer.from(expectedHex, "hex");
      if (actualBuf.length !== expectedBuf.length) return false;
      return crypto.timingSafeEqual(actualBuf, expectedBuf);
    } catch {
      return false;
    }
  };
  const splitPhoneWithCountry = (rawPhone, fallbackCountryCode, explicitDialCode) => {
    const trimmed = String(rawPhone || "").trim();
    let digits = trimmed.replace(/\D/g, "");
    const explicitDial = String(explicitDialCode || "").replace(/\D/g, "");
    const fallbackDial = fallbackCountryCode ? getCountryDialCode(fallbackCountryCode).replace(/\D/g, "") : "";
    let dialDigits = explicitDial || fallbackDial;
    if (!digits) {
      return { dialDigits, localDigits: "" };
    }
    if (trimmed.startsWith("+") || trimmed.startsWith("00")) {
      const detected = detectCountryFromPhone(trimmed, fallbackCountryCode);
      const detectedDial = detected?.dialCode ? detected.dialCode.replace(/\D/g, "") : "";
      if (detectedDial) {
        dialDigits = detectedDial;
      }
    }
    for (let pass = 0; pass < 2; pass++) {
      if (digits.startsWith("00")) {
        const afterZeroZero = digits.slice(2);
        const detectedAfter = detectCountryFromPhone(`+${afterZeroZero}`, fallbackCountryCode);
        const afterDial = detectedAfter?.dialCode ? detectedAfter.dialCode.replace(/\D/g, "") : dialDigits;
        if (afterDial && afterZeroZero.startsWith(afterDial) && afterZeroZero.length - afterDial.length >= 6) {
          dialDigits = afterDial;
          digits = afterZeroZero.slice(afterDial.length);
          continue;
        }
        digits = afterZeroZero;
      }
      if (dialDigits && digits.startsWith(dialDigits) && digits.length - dialDigits.length >= 6) {
        digits = digits.slice(dialDigits.length);
        continue;
      }
      if (digits.startsWith("0")) {
        digits = digits.replace(/^0+/, "");
        continue;
      }
      break;
    }
    const localDigits = digits.replace(/^0+/, "") || digits;
    return { dialDigits, localDigits };
  };
  const normalizeDigits = (val) => {
    const parsed = splitPhoneWithCountry(val);
    return parsed.localDigits || val.replace(/\D/g, "").replace(/^0+/, "");
  };
  const phoneDigitsMatch = (a, b) => {
    const pa = splitPhoneWithCountry(a);
    const pb = splitPhoneWithCountry(b);
    const da = pa.localDigits;
    const dbDigits = pb.localDigits;
    if (da.length < 6 || dbDigits.length < 6) return false;
    if (da === dbDigits) return true;
    const tail = Math.min(9, Math.min(da.length, dbDigits.length));
    return tail >= 7 && da.slice(-tail) === dbDigits.slice(-tail);
  };
  const phoneMatchesWithCountry = (accountPhone, accountCountryCode, inputIdentifier, inputCountryCode, inputDialCode) => {
    const acc = splitPhoneWithCountry(accountPhone, accountCountryCode);
    const inp = splitPhoneWithCountry(inputIdentifier, inputCountryCode, inputDialCode);
    if (acc.dialDigits && inp.dialDigits) {
      if (acc.dialDigits !== inp.dialDigits) {
        return false;
      }
      return inp.localDigits.length >= 6 && acc.localDigits === inp.localDigits;
    }
    return phoneDigitsMatch(accountPhone, inputIdentifier);
  };
  const formatCanonicalFullPhone = (rawPhone, countryCodeUpper, explicitDial) => {
    const dial = String(explicitDial || getCountryDialCode(countryCodeUpper) || "+971").trim();
    const parsed = splitPhoneWithCountry(rawPhone, countryCodeUpper, dial);
    if (!parsed.localDigits) return rawPhone.trim();
    const formattedDial = dial.startsWith("+") ? dial : `+${dial.replace(/\D/g, "")}`;
    return `${formattedDial} ${parsed.localDigits}`;
  };
  const formatServiceLabelForError = (svcId) => {
    const s = normalizePartnerServiceKey(svcId);
    if (s === "eats") return "Smart Eats";
    if (s === "spa") return "SPA Center";
    if (s === "mart") return "MART";
    if (s === "drive") return "Smart Drive";
    if (s === "taxi") return "Taxi Service";
    if (s === "homeservices") return "Home Service";
    if (s === "delivery") return "Delivery Boy";
    return svcId.toUpperCase();
  };
  const isRealPhoneCandidate = (rawPhone) => {
    const digits = String(rawPhone || "").replace(/\D/g, "");
    if (digits.length < 6) return false;
    if (/^0+$/.test(digits)) return false;
    if (digits === "500000000" || digits === "971500000000" || digits.endsWith("500000000")) {
      return false;
    }
    return true;
  };
  function formatServerConflictError(conflict) {
    const what = conflict.matchedBy === "email" ? "email" : "mobile number";
    if (conflict.existingRole === "partner") {
      const svc = conflict.existingServiceId ? formatServiceLabelForError(conflict.existingServiceId) : "Partner";
      return `Already Registered \u2014 This ${what} is already used by an existing ${svc} Partner account. Please log in there or use another ${what}.`;
    }
    return `Already Registered \u2014 This ${what} is already registered as a Customer account. Please log in instead.`;
  }
  function findServerAccountConflict(params) {
    const cleanPhone = String(params.phone || "").trim();
    const cleanEmail = String(params.email || "").trim().toLowerCase();
    const excludeId = String(params.excludeId || "").trim();
    const inputHasRealPhone = isRealPhoneCandidate(cleanPhone);
    const ccUpper = params.countryCode ? normalizeCountryIso(params.countryCode) : void 0;
    const existingUsers = db.prepare("SELECT id, role, phone, email, countryCode FROM users WHERE role IN ('customer', 'driver')").all();
    for (const u of existingUsers) {
      if (excludeId && String(u.id || "") === excludeId) continue;
      const uEmail = String(u.email || "").trim().toLowerCase();
      const uPhone = String(u.phone || "").trim();
      const uCc = u.countryCode ? String(u.countryCode) : void 0;
      if (cleanEmail && uEmail && uEmail === cleanEmail) {
        return { conflict: true, matchedBy: "email", existingRole: String(u.role || "customer") };
      }
      if (inputHasRealPhone && isRealPhoneCandidate(uPhone) && phoneMatchesWithCountry(uPhone, uCc, cleanPhone, ccUpper, params.dialCode)) {
        return { conflict: true, matchedBy: "mobile", existingRole: String(u.role || "customer") };
      }
    }
    const regRows = db.prepare("SELECT id, serviceId, phone, email, countryCode, recordJson FROM partner_registrations").all();
    for (const r of regRows) {
      if (excludeId && String(r.id || "") === excludeId) continue;
      let recEmail = "";
      let recPhone = "";
      if (r.recordJson) {
        try {
          const parsed = JSON.parse(r.recordJson);
          const parsedRp = parsed.registrationProfile;
          recEmail = String(parsed.email || parsedRp?.email || "").trim().toLowerCase();
          recPhone = String(parsed.mobile || parsed.phone || "").trim();
        } catch {
          recEmail = "";
          recPhone = "";
        }
      }
      const rEmail = String(r.email || recEmail || "").trim().toLowerCase();
      const rPhone = String(r.phone || recPhone || "").trim();
      if (cleanEmail && rEmail && rEmail === cleanEmail) {
        return {
          conflict: true,
          matchedBy: "email",
          existingRole: "partner",
          existingServiceId: r.serviceId
        };
      }
      if (inputHasRealPhone && isRealPhoneCandidate(rPhone) && phoneMatchesWithCountry(rPhone, r.countryCode, cleanPhone, ccUpper, params.dialCode)) {
        return {
          conflict: true,
          matchedBy: "mobile",
          existingRole: "partner",
          existingServiceId: r.serviceId
        };
      }
    }
    const riderRows = db.prepare("SELECT id, recordJson FROM delivery_riders").all();
    for (const row of riderRows) {
      if (excludeId && String(row.id || "") === excludeId) continue;
      try {
        const rec = JSON.parse(row.recordJson);
        const rEmail = String(rec.email || "").trim().toLowerCase();
        const rPhone = String(rec.mobile || rec.phone || "").trim();
        const rCc = rec.countryCode ? String(rec.countryCode) : void 0;
        if (cleanEmail && rEmail && rEmail === cleanEmail) {
          return { conflict: true, matchedBy: "email", existingRole: "partner", existingServiceId: "delivery" };
        }
        if (inputHasRealPhone && isRealPhoneCandidate(rPhone) && phoneMatchesWithCountry(rPhone, rCc, cleanPhone, ccUpper, params.dialCode)) {
          return { conflict: true, matchedBy: "mobile", existingRole: "partner", existingServiceId: "delivery" };
        }
      } catch {
      }
    }
    return { conflict: false };
  }
  app.post("/api/auth/check-availability", (req, res) => {
    try {
      const body = req.body || {};
      const cleanPhone = String(body.phone || body.mobile || "").trim();
      const cleanEmail = String(body.email || "").trim().toLowerCase();
      const conflict = findServerAccountConflict({
        phone: cleanPhone,
        email: cleanEmail,
        countryCode: body.countryCode,
        dialCode: body.dialCode,
        excludeId: body.excludeId
      });
      if (conflict.conflict) {
        res.status(409).json({
          ok: false,
          available: false,
          error: formatServerConflictError(conflict)
        });
        return;
      }
      res.json({ ok: true, available: true });
    } catch {
      res.json({ ok: true, available: true });
    }
  });
  app.post("/api/auth/customer-register", (req, res) => {
    try {
      const body = req.body || {};
      const cleanName = String(body.name || "").trim();
      const cleanPhone = String(body.phone || body.mobile || "").trim();
      const cleanEmail = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const phoneDigits = cleanPhone.replace(/\D/g, "");
      if (cleanName.length < 2) {
        res.status(400).json({ error: "Please enter your full name." });
        return;
      }
      if (phoneDigits.length < 6 && !cleanEmail) {
        res.status(400).json({ error: "Please enter a valid mobile number or email." });
        return;
      }
      if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        res.status(400).json({ error: "Please enter a valid email address." });
        return;
      }
      if (password.length < 4) {
        res.status(400).json({ error: "Password must be at least 4 characters." });
        return;
      }
      const inferredConflictCountry = String(
        body.countryCode || (cleanPhone ? detectCountryFromPhone(cleanPhone)?.code : "") || ""
      ).trim();
      const serverConflict = findServerAccountConflict({
        phone: cleanPhone,
        email: cleanEmail,
        countryCode: inferredConflictCountry || void 0,
        dialCode: body.dialCode
      });
      if (serverConflict.conflict) {
        res.status(409).json({
          ok: false,
          error: formatServerConflictError(serverConflict)
        });
        return;
      }
      const ccLower = String(
        body.countryCode || (cleanPhone ? detectCountryFromPhone(cleanPhone)?.code : "") || "ae"
      ).toLowerCase();
      const cleanCity = String(body.city || "").trim();
      const coords = resolveCityCoordinates(cleanCity, ccLower);
      const id = String(body.id || "").trim() || `u_cust_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      const myReferralCode = generateReferralCodeForUser(id, cleanName);
      const photo = String(body.photoUrl || "").trim() || IMAGES.customerAvatar;
      const hasDocsPayload = Boolean(
        body.idNumber || body.idExpiryDate || body.profilePhoto || body.idFrontPhoto || body.idBackPhoto || body.passportPhoto || body.drivingLicenseOrVisaPhoto || body.selfiePhoto || body.documents || body.otpVerified !== void 0 || body.source
      );
      const customerDocsObj = hasDocsPayload ? {
        ...body.idNumber ? { idNumber: String(body.idNumber).trim() } : {},
        ...body.idExpiryDate ? { idExpiryDate: String(body.idExpiryDate).trim() } : {},
        ...body.profilePhoto ? { profilePhoto: body.profilePhoto } : {},
        ...body.idFrontPhoto ? { idFrontPhoto: body.idFrontPhoto } : {},
        ...body.idBackPhoto ? { idBackPhoto: body.idBackPhoto } : {},
        ...body.passportPhoto ? { passportPhoto: body.passportPhoto } : {},
        ...body.drivingLicenseOrVisaPhoto ? { drivingLicenseOrVisaPhoto: body.drivingLicenseOrVisaPhoto } : {},
        ...body.selfiePhoto ? { selfiePhoto: body.selfiePhoto } : {},
        ...body.documents && typeof body.documents === "object" ? { documents: body.documents } : {},
        ...body.otpVerified !== void 0 ? { otpVerified: Boolean(body.otpVerified) } : {},
        ...body.source ? { source: String(body.source).trim() } : { source: "app" }
      } : { source: "app" };
      db.prepare(`
        INSERT INTO users (
          id, role, name, phone, email, photo, countryCode, city, language,
          approvalStatus, autoVerified, autoVerifyCheckedAt, isOnline, currentLat, currentLng, walletBalance, bonusBalance,
          rating, referralCode, createdAt, approvedAt, customerDocsJson
        ) VALUES (?, 'customer', ?, ?, ?, ?, ?, ?, ?, 'approved', 1, ?, 1, ?, ?, 0, 0, 5.0, ?, ?, ?, ?)
      `).run(
        id,
        cleanName,
        cleanPhone || "",
        cleanEmail || "",
        photo,
        ccLower,
        cleanCity,
        String(body.language || "en"),
        nowIso,
        coords.lat,
        coords.lng,
        myReferralCode,
        nowIso,
        nowIso,
        JSON.stringify(customerDocsObj)
      );
      const passwordHash = hashPartnerSecret(password);
      db.prepare(`
        INSERT INTO customer_auth_credentials (userId, passwordHash, createdAt, updatedAt)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(userId) DO UPDATE SET passwordHash = excluded.passwordHash, updatedAt = excluded.updatedAt
      `).run(id, passwordHash, nowIso, nowIso);
      const referralReward = applyCompanyReferralBonus(id, body.referralCode);
      const row = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
      const custIso = normalizeCountryIso(String(row.countryCode || ccLower));
      const customerPayload = {
        id: String(row.id || id),
        name: String(row.name || cleanName),
        mobile: String(row.phone || cleanPhone),
        phone: String(row.phone || cleanPhone),
        email: row.email ? String(row.email) : cleanEmail,
        photoUrl: row.photo ? String(row.photo) : photo,
        countryCode: custIso,
        customerCountry: getCountryDisplayName(custIso),
        customerCountryCode: getCountryDialCode(custIso),
        city: row.city ? String(row.city) : cleanCity,
        language: row.language ? String(row.language) : String(body.language || "en"),
        walletBalance: Number(row.walletBalance || 0),
        bonusBalance: Number(row.bonusBalance || 0),
        referralCode: row.referralCode ? String(row.referralCode) : myReferralCode,
        approvalStatus: String(row.approvalStatus || "approved"),
        autoVerified: row.autoVerified !== void 0 ? Boolean(row.autoVerified) : true,
        autoVerifyCheckedAt: row.autoVerifyCheckedAt ? String(row.autoVerifyCheckedAt) : nowIso,
        ...customerDocsObj,
        rejectReason: row.rejectionReason ? String(row.rejectionReason) : void 0,
        approvedAt: row.approvedAt ? String(row.approvedAt) : nowIso,
        createdAt: String(row.createdAt || nowIso)
      };
      broadcastServerEvent("customer:registered", { customer: customerPayload });
      res.json({
        ok: true,
        pendingApproval: false,
        referralReward,
        customer: customerPayload
      });
    } catch (err) {
      console.error("Customer register error:", err);
      if (!res.headersSent) {
        res.status(500).json({ error: "Unable to create customer account right now. Please try again." });
      }
    }
  });
  app.post("/api/auth/customer-login", (req, res) => {
    try {
      const body = req.body || {};
      const identifier = String(body.identifier || "").trim();
      const password = String(body.password || "");
      const isEmail = identifier.includes("@");
      if (!identifier) {
        res.status(400).json({ error: "Please enter your mobile number or email." });
        return;
      }
      if (!isEmail && identifier.replace(/\D/g, "").length < 6) {
        res.status(400).json({ error: "Please enter a valid mobile number or email." });
        return;
      }
      if (!password) {
        res.status(400).json({ error: "Please enter your password." });
        return;
      }
      const customers = db.prepare("SELECT id, phone, email, countryCode FROM users WHERE role = 'customer'").all();
      const cleanLower = identifier.toLowerCase();
      const matchedSummary = customers.find((u) => {
        if (isEmail) {
          return String(u.email || "").trim().toLowerCase() === cleanLower;
        }
        return phoneMatchesWithCountry(
          String(u.phone || ""),
          u.countryCode ? String(u.countryCode) : void 0,
          identifier,
          body.countryCode,
          body.dialCode
        );
      });
      if (!matchedSummary) {
        res.status(404).json({
          error: `No customer account found for this ${isEmail ? "email" : "mobile number"}. Please create a customer account.`
        });
        return;
      }
      const matchedId = String(matchedSummary.id);
      const cred = db.prepare("SELECT passwordHash FROM customer_auth_credentials WHERE userId = ?").get(matchedId);
      if (!cred) {
        res.status(401).json({
          error: "No password set on server for this account. Please sign in with Google or use Forgot Password."
        });
        return;
      }
      if (!verifyPartnerSecret(password, cred.passwordHash)) {
        res.status(401).json({ error: "Incorrect password for this customer account." });
        return;
      }
      const matched = db.prepare("SELECT * FROM users WHERE id = ?").get(matchedId);
      if (!matched) {
        res.status(404).json({ error: "Customer account not found." });
        return;
      }
      const rawCustStatus = String(matched.approvalStatus || "approved").toLowerCase();
      const status = rawCustStatus === "pending" ? "approved" : rawCustStatus;
      const rejectReason = matched.rejectionReason ? String(matched.rejectionReason) : void 0;
      const matchedCustIso = normalizeCountryIso(String(matched.countryCode || "AE"));
      let matchedCustDocs = {};
      if (matched.customerDocsJson) {
        try {
          matchedCustDocs = JSON.parse(String(matched.customerDocsJson));
        } catch {
          matchedCustDocs = {};
        }
      }
      const customerPayload = {
        id: matchedId,
        name: String(matched.name || "Customer"),
        mobile: String(matched.phone || ""),
        phone: String(matched.phone || ""),
        email: matched.email ? String(matched.email) : "",
        photoUrl: matched.photo ? String(matched.photo) : "",
        countryCode: matchedCustIso,
        customerCountry: getCountryDisplayName(matchedCustIso),
        customerCountryCode: getCountryDialCode(matchedCustIso),
        approvalStatus: status,
        autoVerified: Boolean(matched.autoVerified),
        autoVerifyCheckedAt: matched.autoVerifyCheckedAt ? String(matched.autoVerifyCheckedAt) : void 0,
        ...matchedCustDocs,
        rejectReason,
        approvedAt: matched.approvedAt ? String(matched.approvedAt) : void 0,
        createdAt: String(matched.createdAt || (/* @__PURE__ */ new Date()).toISOString())
      };
      if (status === "rejected" || status === "blocked") {
        res.status(403).json({
          ok: false,
          approvalStatus: status,
          rejectReason,
          customer: customerPayload,
          error: status === "blocked" ? `Your customer account is Blocked by Admin.${rejectReason ? ` Reason: ${rejectReason}` : ""}` : `Your customer account was Rejected by Admin.${rejectReason ? ` Reason: ${rejectReason}` : ""}`
        });
        return;
      }
      db.prepare("UPDATE users SET isOnline = 1 WHERE id = ?").run(matchedId);
      res.json({ ok: true, customer: customerPayload });
    } catch (err) {
      console.error("Customer login error:", err);
      if (!res.headersSent) {
        res.status(500).json({ error: "Unable to log in right now. Please try again." });
      }
    }
  });
  app.post("/api/auth/customer-firebase-sync", async (req, res) => {
    try {
      const body = req.body || {};
      const idToken = String(body.firebaseIdToken || "").trim();
      if (!idToken) {
        res.status(400).json({ error: "Missing Firebase ID token." });
        return;
      }
      const settings = getSettings();
      const verified = await verifyFirebaseGoogleIdTokenOnServer(idToken, settings);
      if (!verified.ok || !verified.uid || !verified.email) {
        res.status(401).json({ error: verified.error || "Could not verify Firebase account token." });
        return;
      }
      const uid = String(verified.uid).trim();
      const cleanEmail = String(verified.email).trim().toLowerCase();
      const cleanPhone = String(body.phone || "").trim();
      const cleanCity = String(body.city || "").trim();
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      const existingRow = db.prepare("SELECT * FROM users WHERE (id = ? OR LOWER(TRIM(email)) = ?) AND role = 'customer' LIMIT 1").get(uid, cleanEmail);
      const partnerConflict = findServerAccountConflict({
        email: cleanEmail,
        phone: cleanPhone,
        countryCode: body.countryCode,
        excludeId: existingRow ? String(existingRow.id) : uid
      });
      if (partnerConflict.conflict && partnerConflict.existingRole === "partner") {
        res.status(409).json({
          ok: false,
          error: formatServerConflictError(partnerConflict)
        });
        return;
      }
      if (existingRow) {
        const rawStatus = String(existingRow.approvalStatus || "approved").toLowerCase();
        const effectiveStatus = rawStatus === "pending" ? "approved" : rawStatus;
        const rejectReason = existingRow.rejectionReason ? String(existingRow.rejectionReason) : void 0;
        const custIso2 = normalizeCountryIso(String(existingRow.countryCode || body.countryCode || "AE"));
        let rowDocs = {};
        if (existingRow.customerDocsJson) {
          try {
            rowDocs = JSON.parse(String(existingRow.customerDocsJson));
          } catch {
            rowDocs = {};
          }
        }
        const customerPayload2 = {
          id: String(existingRow.id),
          name: String(existingRow.name || body.name || verified.displayName || cleanEmail.split("@")[0] || "Customer"),
          mobile: String(existingRow.phone || cleanPhone || ""),
          phone: String(existingRow.phone || cleanPhone || ""),
          email: existingRow.email ? String(existingRow.email) : cleanEmail,
          photoUrl: existingRow.photo ? String(existingRow.photo) : verified.photoUrl || IMAGES.customerAvatar,
          countryCode: custIso2,
          customerCountry: getCountryDisplayName(custIso2),
          customerCountryCode: getCountryDialCode(custIso2),
          city: existingRow.city ? String(existingRow.city) : cleanCity,
          approvalStatus: effectiveStatus,
          autoVerified: Boolean(existingRow.autoVerified),
          ...rowDocs,
          rejectReason,
          createdAt: String(existingRow.createdAt || nowIso)
        };
        if (effectiveStatus === "rejected" || effectiveStatus === "blocked") {
          res.status(403).json({
            ok: false,
            approvalStatus: effectiveStatus,
            rejectReason,
            customer: customerPayload2,
            error: effectiveStatus === "blocked" ? `Your customer account is Blocked by Admin.${rejectReason ? ` Reason: ${rejectReason}` : ""}` : `Your customer account was Rejected by Admin.${rejectReason ? ` Reason: ${rejectReason}` : ""}`
          });
          return;
        }
        db.prepare("UPDATE users SET isOnline = 1, email = COALESCE(NULLIF(email, ''), ?) WHERE id = ?").run(
          cleanEmail,
          String(existingRow.id)
        );
        res.json({ ok: true, customer: customerPayload2 });
        return;
      }
      const ccLower = String(
        body.countryCode || (cleanPhone ? detectCountryFromPhone(cleanPhone)?.code : "") || "ae"
      ).toLowerCase();
      const coords = resolveCityCoordinates(cleanCity, ccLower);
      const cleanName = String(body.name || verified.displayName || "").trim() || cleanEmail.split("@")[0] || "Smart Choice Customer";
      const photo = String(verified.photoUrl || "").trim() || IMAGES.customerAvatar;
      const myReferralCode = generateReferralCodeForUser(uid, cleanName);
      const docsJson = JSON.stringify({ source: "firebase_email", otpVerified: Boolean(verified.emailVerified) });
      db.prepare(`
        INSERT INTO users (
          id, role, name, phone, email, photo, countryCode, city, language,
          approvalStatus, autoVerified, autoVerifyCheckedAt, isOnline, currentLat, currentLng, walletBalance, bonusBalance,
          rating, referralCode, createdAt, approvedAt, customerDocsJson
        ) VALUES (?, 'customer', ?, ?, ?, ?, ?, ?, 'en', 'approved', 1, ?, 1, ?, ?, 0, 0, 5.0, ?, ?, ?, ?)
      `).run(
        uid,
        cleanName,
        cleanPhone,
        cleanEmail,
        photo,
        ccLower,
        cleanCity,
        nowIso,
        coords.lat,
        coords.lng,
        myReferralCode,
        nowIso,
        nowIso,
        docsJson
      );
      const custIso = normalizeCountryIso(ccLower);
      const customerPayload = {
        id: uid,
        name: cleanName,
        mobile: cleanPhone,
        phone: cleanPhone,
        email: cleanEmail,
        photoUrl: photo,
        countryCode: custIso,
        customerCountry: getCountryDisplayName(custIso),
        customerCountryCode: getCountryDialCode(custIso),
        city: cleanCity,
        approvalStatus: "approved",
        autoVerified: true,
        autoVerifyCheckedAt: nowIso,
        source: "firebase_email",
        createdAt: nowIso
      };
      broadcastServerEvent("customer:registered", { customer: customerPayload });
      res.json({ ok: true, customer: customerPayload });
    } catch (err) {
      console.error("Customer Firebase sync error:", err);
      if (!res.headersSent) {
        res.status(500).json({ error: "Unable to sync customer account right now." });
      }
    }
  });
  app.post("/api/auth/customer-reset-password", (req, res) => {
    try {
      const body = req.body || {};
      const identifier = String(body.identifier || "").trim();
      const newPassword = String(body.newPassword || "");
      const isEmail = identifier.includes("@");
      if (!identifier) {
        res.status(400).json({ error: "Please enter your mobile number or email." });
        return;
      }
      if (newPassword.length < 4) {
        res.status(400).json({ error: "New password must be at least 4 characters." });
        return;
      }
      const customers = db.prepare("SELECT id, phone, email, countryCode FROM users WHERE role = 'customer'").all();
      const cleanLower = identifier.toLowerCase();
      const matched = customers.find(
        (u) => isEmail ? String(u.email || "").trim().toLowerCase() === cleanLower : phoneMatchesWithCountry(
          String(u.phone || ""),
          u.countryCode ? String(u.countryCode) : void 0,
          identifier,
          body.countryCode,
          body.dialCode
        )
      );
      if (!matched) {
        res.status(404).json({ error: "No customer account found matching that mobile number or email." });
        return;
      }
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      const passwordHash = hashPartnerSecret(newPassword);
      db.prepare(`
        INSERT INTO customer_auth_credentials (userId, passwordHash, createdAt, updatedAt)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(userId) DO UPDATE SET passwordHash = excluded.passwordHash, updatedAt = excluded.updatedAt
      `).run(String(matched.id), passwordHash, nowIso, nowIso);
      res.json({ ok: true });
    } catch (err) {
      console.error("Customer reset password error:", err);
      if (!res.headersSent) {
        res.status(500).json({ error: "Unable to reset password right now. Please try again." });
      }
    }
  });
  app.post("/api/auth/partner-register", (req, res) => {
    try {
      const body = req.body || {};
      const rawService = normalizePartnerServiceKey(body.serviceId || "drive") || "drive";
      if (rawService === "marketplace") {
        res.status(400).json({ error: "Marketplace is customer-only and does not use Partner accounts." });
        return;
      }
      const origService = normalizePartnerServiceKey(body.originalServiceId || rawService) || rawService;
      const rawPhoneInput = String(body.phone || body.mobile || "").trim();
      const rp = body.registrationProfile || {};
      const rawWaInput = String(body.whatsappNumber || rp.whatsappNumber || rawPhoneInput).trim();
      const cleanEmail = String(body.email || rp.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const phoneDigits = rawPhoneInput.replace(/\D/g, "");
      const inferredCcLower = String(
        body.countryCode || rp.countryCode || detectCountryFromPhone(rawPhoneInput)?.code || "ae"
      ).toLowerCase();
      const inferredCcUpper = normalizeCountryIso(inferredCcLower);
      const cleanPhone = formatCanonicalFullPhone(
        rawPhoneInput,
        inferredCcUpper,
        body.dialCode ? String(body.dialCode) : void 0
      );
      const waDetectedIso = detectCountryIsoFromPhone(rawWaInput) || inferredCcUpper;
      const cleanWhatsapp = rawWaInput ? formatCanonicalFullPhone(
        rawWaInput,
        waDetectedIso,
        rawWaInput.startsWith("+") ? void 0 : body.dialCode ? String(body.dialCode) : void 0
      ) : cleanPhone;
      if (splitPhoneWithCountry(rawPhoneInput, inferredCcUpper, body.dialCode).localDigits.length < 6 && phoneDigits.length < 6) {
        res.status(400).json({ error: "Please enter a valid mobile number." });
        return;
      }
      if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        res.status(400).json({ error: "Please enter a valid email address." });
        return;
      }
      if (password.length < 4) {
        res.status(400).json({ error: "Password must be at least 4 characters." });
        return;
      }
      const unifiedConflict = findServerAccountConflict({
        phone: cleanPhone,
        email: cleanEmail,
        countryCode: inferredCcUpper,
        dialCode: body.dialCode ? String(body.dialCode) : void 0
      });
      if (unifiedConflict.conflict) {
        res.status(409).json({
          ok: false,
          error: formatServerConflictError(unifiedConflict)
        });
        return;
      }
      const cleanName = String(body.name || "").trim() || (cleanEmail ? cleanEmail.split("@")[0] : "") || `${formatServiceLabelForError(origService)} Partner`;
      const ccLower = inferredCcUpper.toLowerCase();
      const ccUpper = inferredCcUpper;
      const cityStr = String(body.city || rp.city || "").trim();
      const areaStr = String(body.area || rp.area || "").trim();
      const initialCoords = resolveCityCoordinates(cityStr, ccLower);
      const id = String(body.id || "").trim() || `ptn_${origService}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      const photoUrl = String(body.photoUrl || "").trim() || IMAGES.driverAvatar;
      const isRidePartner = rawService === "drive" || rawService === "taxi" || origService === "taxi";
      let createdUser;
      let referralReward = { applied: false };
      if (isRidePartner) {
        const rawVeh = String(
          body.vehicleDetails?.vehicleType || "car"
        ).toLowerCase();
        const canonicalVeh = normalizeCanonicalVehicleServer(rawVeh);
        const vehicleType = canonicalVeh === "bike" ? "bike" : canonicalVeh === "recovery" ? "recovery" : canonicalVeh === "pickup15ton" ? "pickup15ton" : canonicalVeh === "pickup3ton" ? "pickup3ton" : canonicalVeh === "pickup1ton" ? "pickup1ton" : "car";
        const spec = getResolvedVehicleSpec(vehicleType);
        const myReferralCode = generateReferralCodeForUser(id, cleanName);
        db.prepare(`
          INSERT INTO users (
            id, role, name, phone, whatsappNumber, email, photo, countryCode, city, language,
            vehicleType, vehicleLabel, plateNumber, approvalStatus, isOnline,
            walletBalance, bonusBalance, todayEarning, weekEarning, completedTrips,
            tripBonusProgress, cashInHand, cardTotal, cashTotal, walletTotal, rating,
            currentLat, currentLng, referralCode, createdAt, approvedAt
          ) VALUES (
            @id, 'driver', @name, @phone, @whatsappNumber, @email, @photo, @countryCode, @city, @language,
            @vehicleType, @vehicleLabel, @plateNumber, 'approved', 1,
            0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 5.0,
            @currentLat, @currentLng, @referralCode, @createdAt, @createdAt
          )
        `).run({
          id,
          name: cleanName,
          phone: cleanPhone,
          whatsappNumber: cleanWhatsapp,
          email: cleanEmail,
          photo: photoUrl,
          countryCode: ccLower,
          city: cityStr,
          language: String(body.language || "en"),
          vehicleType,
          vehicleLabel: spec.shortName,
          plateNumber: String(
            body.vehicleDetails?.plateNumber || "SC-PARTNER"
          ),
          currentLat: initialCoords.lat,
          currentLng: initialCoords.lng,
          referralCode: myReferralCode,
          createdAt: nowIso
        });
        referralReward = applyCompanyReferralBonus(id, body.referralCode);
        createdUser = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
      }
      const passwordHash = hashPartnerSecret(password);
      db.prepare(`
        INSERT INTO partner_auth_credentials (userId, passwordHash, createdAt, updatedAt)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(userId) DO UPDATE SET passwordHash = excluded.passwordHash, updatedAt = excluded.updatedAt
      `).run(id, passwordHash, nowIso, nowIso);
      const normalizedRegProfile = body.registrationProfile ? { ...body.registrationProfile, whatsappNumber: cleanWhatsapp } : { whatsappNumber: cleanWhatsapp };
      const regPayload = {
        id,
        serviceId: rawService,
        originalServiceId: origService,
        name: cleanName,
        mobile: cleanPhone,
        phone: cleanPhone,
        whatsappNumber: cleanWhatsapp,
        email: cleanEmail,
        countryCode: ccUpper,
        partnerCountry: getCountryDisplayName(ccUpper),
        partnerCountryCode: String(body.dialCode || getCountryDialCode(ccUpper)),
        partnerCity: cityStr,
        dialCode: String(body.dialCode || getCountryDialCode(ccUpper)),
        currency: String(body.currency || getCountryCurrencyCode(ccUpper)),
        city: cityStr,
        area: areaStr,
        photoUrl,
        approvalStatus: "approved",
        ...body.vehicleDetails ? { vehicleDetails: body.vehicleDetails } : {},
        registrationProfile: normalizedRegProfile,
        createdAt: nowIso
      };
      db.prepare(`
        INSERT OR REPLACE INTO partner_registrations (
          id, serviceId, originalServiceId, name, phone, whatsappNumber, email, countryCode, city, area,
          photoUrl, approvalStatus, rejectReason, moreDocsRequestNote, recordJson, createdAtIso, updatedAtIso
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved', NULL, NULL, ?, ?, ?)
      `).run(
        id,
        rawService,
        origService,
        cleanName,
        cleanPhone,
        cleanWhatsapp,
        cleanEmail,
        ccUpper,
        cityStr,
        areaStr,
        photoUrl,
        JSON.stringify(regPayload),
        nowIso,
        nowIso
      );
      if (rawService === "delivery") {
        try {
          const delDetails = rp.deliveryDetails || {};
          syncDeliveryRiderFromPartnerPayloadServer({
            id,
            name: cleanName,
            phone: cleanPhone,
            mobile: cleanPhone,
            whatsappNumber: cleanWhatsapp,
            email: cleanEmail,
            photoUrl,
            countryCode: ccUpper,
            city: cityStr || "Dubai",
            area: areaStr,
            lat: initialCoords.lat,
            lng: initialCoords.lng,
            vehicleType: String(
              body.vehicleDetails?.vehicleType || delDetails.vehicleType || "Bike"
            ),
            plateNumber: String(
              body.vehicleDetails?.vehicleNumberPlate || delDetails.plateNumber || ""
            ),
            approvalStatus: "approved",
            isOnline: true
          });
        } catch {
        }
      }
      broadcastServerEvent("partner:registered", { partner: regPayload });
      res.json({
        ok: true,
        pendingApproval: false,
        referralReward,
        partner: regPayload,
        user: createdUser ? { ...createdUser, isOnline: Boolean(createdUser.isOnline) } : regPayload
      });
    } catch (err) {
      console.error("Partner register error:", err);
      if (!res.headersSent) {
        res.status(500).json({ error: "Unable to create partner account right now. Please try again." });
      }
    }
  });
  function findPartnerRecordForAuthServer(params) {
    const reqSvc = normalizePartnerServiceKey(params.requestedService);
    const identifier = params.identifier.trim();
    const rawId = (params.rawIdentifier || identifier).trim();
    const isEmail = identifier.includes("@");
    const cleanLower = identifier.toLowerCase();
    const matchesEntry = (phoneVal, emailVal, recCountryCode) => {
      if (isEmail) {
        return String(emailVal || "").trim().toLowerCase() === cleanLower;
      }
      const pStr = String(phoneVal || "");
      const ccStr = recCountryCode ? String(recCountryCode) : void 0;
      return phoneMatchesWithCountry(pStr, ccStr, identifier, params.countryCode, params.dialCode) || rawId !== identifier && phoneMatchesWithCountry(pStr, ccStr, rawId, params.countryCode, params.dialCode);
    };
    const allRegs = db.prepare(
      "SELECT id, serviceId, originalServiceId, phone, email, countryCode, recordJson, createdAtIso FROM partner_registrations ORDER BY createdAtIso DESC"
    ).all();
    const matchingRegs = allRegs.filter((r) => {
      let recEmail = r.email || "";
      let recMobile = r.phone || "";
      if (r.recordJson) {
        try {
          const parsed = JSON.parse(r.recordJson);
          const parsedRp = parsed.registrationProfile;
          if (!recEmail) recEmail = String(parsed.email || parsedRp?.email || "");
          if (!recMobile) recMobile = String(parsed.mobile || parsed.phone || "");
        } catch {
        }
      }
      return matchesEntry(recMobile, recEmail, r.countryCode);
    });
    const riderRows = db.prepare("SELECT id, recordJson FROM delivery_riders ORDER BY updatedAtIso DESC").all();
    const matchingDeliveryRiderRow = riderRows.map((row) => {
      try {
        return JSON.parse(row.recordJson);
      } catch {
        return null;
      }
    }).filter((rec) => Boolean(rec && rec.id)).find((rec) => matchesEntry(rec.mobile || rec.phone, rec.email, rec.countryCode));
    const drivers = db.prepare("SELECT id, phone, email, countryCode FROM users WHERE role = 'driver'").all();
    const matchingDriverSummary = drivers.find((u) => matchesEntry(u.phone, u.email, u.countryCode));
    if (reqSvc === "delivery") {
      const deliveryReg = matchingRegs.find(
        (r) => normalizePartnerServiceKey(r.serviceId) === "delivery" || normalizePartnerServiceKey(r.originalServiceId) === "delivery"
      );
      if (deliveryReg) {
        return {
          matchedId: deliveryReg.id,
          matchedServiceId: "delivery",
          matchedRegSummary: deliveryReg,
          matchedDeliveryRider: matchingDeliveryRiderRow
        };
      }
      if (matchingDeliveryRiderRow) {
        return {
          matchedId: String(matchingDeliveryRiderRow.id),
          matchedServiceId: "delivery",
          matchedDeliveryRider: matchingDeliveryRiderRow
        };
      }
      if (matchingRegs.length > 0) {
        const otherSvc = normalizePartnerServiceKey(
          matchingRegs[0].originalServiceId || matchingRegs[0].serviceId || "drive"
        );
        return {
          matchedId: "",
          matchedServiceId: "",
          wrongServiceError: `This partner account belongs to ${formatServiceLabelForError(
            otherSvc
          )}. Delivery Boy login only searches Delivery Boy Partner accounts.`
        };
      }
      if (matchingDriverSummary) {
        return {
          matchedId: "",
          matchedServiceId: "",
          wrongServiceError: "This partner account belongs to Smart Drive. Delivery Boy login only searches Delivery Boy Partner accounts."
        };
      }
      return { matchedId: "", matchedServiceId: "" };
    }
    let matchedRegSummary = matchingRegs[0];
    if (reqSvc && matchingRegs.length > 0) {
      const exactForSvc = matchingRegs.find(
        (r) => normalizePartnerServiceKey(r.serviceId) === reqSvc || normalizePartnerServiceKey(r.originalServiceId) === reqSvc
      );
      if (exactForSvc) {
        matchedRegSummary = exactForSvc;
      } else {
        const registeredSvc = String(
          matchingRegs[0].originalServiceId || matchingRegs[0].serviceId || "drive"
        );
        return {
          matchedId: "",
          matchedServiceId: "",
          wrongServiceError: `This partner account belongs to ${formatServiceLabelForError(
            registeredSvc
          )}. One person can only join 1 partner service \u2014 please log in under ${formatServiceLabelForError(
            registeredSvc
          )}.`
        };
      }
    } else if (!matchedRegSummary && matchingDriverSummary && reqSvc && reqSvc !== "drive" && reqSvc !== "taxi") {
      return {
        matchedId: "",
        matchedServiceId: "",
        wrongServiceError: "This partner account belongs to Smart Drive. One person can only join 1 partner service \u2014 please log in under Smart Drive."
      };
    }
    if (matchedRegSummary) {
      return {
        matchedId: matchedRegSummary.id,
        matchedServiceId: normalizePartnerServiceKey(
          matchedRegSummary.originalServiceId || matchedRegSummary.serviceId
        ),
        matchedRegSummary,
        matchedDriverSummary: matchingDriverSummary && String(matchingDriverSummary.id) === matchedRegSummary.id ? matchingDriverSummary : void 0
      };
    }
    if (!reqSvc && matchingDeliveryRiderRow) {
      return {
        matchedId: String(matchingDeliveryRiderRow.id),
        matchedServiceId: "delivery",
        matchedDeliveryRider: matchingDeliveryRiderRow
      };
    }
    if (matchingDriverSummary) {
      return {
        matchedId: String(matchingDriverSummary.id),
        matchedServiceId: reqSvc || "drive",
        matchedDriverSummary: matchingDriverSummary
      };
    }
    return { matchedId: "", matchedServiceId: "" };
  }
  app.post("/api/auth/partner-login", (req, res) => {
    try {
      const body = req.body || {};
      const requestedService = normalizePartnerServiceKey(body.serviceId);
      const identifier = String(body.identifier || "").trim();
      const rawIdentifier = String(body.rawIdentifier || identifier).trim();
      const password = String(body.password || "");
      const isEmail = identifier.includes("@");
      if (requestedService === "marketplace") {
        res.status(400).json({ error: "Marketplace is customer-only and has no Partner portal." });
        return;
      }
      if (!identifier) {
        res.status(400).json({ error: "Please enter your Mobile Number or Email." });
        return;
      }
      if (isEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier)) {
        res.status(400).json({ error: "Please enter a valid email address." });
        return;
      }
      if (!isEmail && splitPhoneWithCountry(rawIdentifier, body.countryCode, body.dialCode).localDigits.length < 6 && identifier.replace(/\D/g, "").length < 6) {
        res.status(400).json({ error: "Please enter a valid mobile number or email." });
        return;
      }
      if (!password) {
        res.status(400).json({ error: "Please enter your password." });
        return;
      }
      const found = findPartnerRecordForAuthServer({
        requestedService,
        identifier,
        rawIdentifier,
        countryCode: body.countryCode,
        dialCode: body.dialCode
      });
      if (found.wrongServiceError) {
        res.status(403).json({ error: found.wrongServiceError });
        return;
      }
      const { matchedId, matchedRegSummary, matchedDriverSummary, matchedDeliveryRider } = found;
      if (!matchedId) {
        res.status(404).json({
          error: `No ${requestedService === "delivery" ? "Delivery Boy partner" : "partner"} account found for this ${isEmail ? "email" : "mobile number"}. Please create a partner account.`
        });
        return;
      }
      const cred = db.prepare("SELECT passwordHash FROM partner_auth_credentials WHERE userId = ?").get(matchedId);
      if (!cred) {
        res.status(401).json({
          ok: false,
          missingCredential: true,
          error: "No password set for this partner account on server. Please tap Forgot Password to reset your password and log in."
        });
        return;
      }
      if (!verifyPartnerSecret(password, cred.passwordHash)) {
        res.status(401).json({ error: "Incorrect password for this partner account." });
        return;
      }
      const matchedReg = matchedRegSummary ? db.prepare("SELECT * FROM partner_registrations WHERE id = ?").get(matchedRegSummary.id) : void 0;
      const matchingDriver = matchedDriverSummary ? db.prepare("SELECT * FROM users WHERE id = ?").get(String(matchedDriverSummary.id)) : void 0;
      let parsedRecord = {};
      if (matchedReg?.recordJson) {
        try {
          parsedRecord = JSON.parse(matchedReg.recordJson);
        } catch {
          parsedRecord = {};
        }
      }
      const rawPartnerStatus = String(
        matchedReg?.approvalStatus || matchingDriver?.approvalStatus || matchedDeliveryRider?.approvalStatus || "approved"
      ).toLowerCase();
      const currentStatus = rawPartnerStatus === "pending" || rawPartnerStatus === "more_docs_requested" ? "approved" : rawPartnerStatus;
      const reasonText = String(
        matchedReg?.rejectReason || matchingDriver?.rejectionReason || ""
      ).trim();
      const moreDocsNote = String(matchedReg?.moreDocsRequestNote || "").trim();
      const partnerIso = normalizeCountryIso(
        String(
          matchedReg?.countryCode || matchingDriver?.countryCode || matchedDeliveryRider?.countryCode || "AE"
        )
      );
      const partnerCityVal = String(
        matchedReg?.city || matchingDriver?.city || matchedDeliveryRider?.city || ""
      );
      const resolvedServiceId = normalizePartnerServiceKey(
        matchedReg?.serviceId || (matchedDeliveryRider ? "delivery" : "") || requestedService || "drive"
      ) || "drive";
      const partnerPayload = {
        ...parsedRecord,
        id: matchedId,
        serviceId: resolvedServiceId,
        originalServiceId: normalizePartnerServiceKey(
          String(
            matchedReg?.originalServiceId || parsedRecord.originalServiceId || resolvedServiceId
          )
        ) || resolvedServiceId,
        name: matchedReg?.name || String(matchingDriver?.name || matchedDeliveryRider?.name || "Partner"),
        mobile: matchedReg?.phone || String(matchingDriver?.phone || matchedDeliveryRider?.mobile || ""),
        phone: matchedReg?.phone || String(matchingDriver?.phone || matchedDeliveryRider?.mobile || ""),
        email: matchedReg?.email || String(matchingDriver?.email || matchedDeliveryRider?.email || ""),
        countryCode: partnerIso,
        partnerCountry: getCountryDisplayName(partnerIso),
        partnerCountryCode: String(
          parsedRecord.partnerCountryCode || parsedRecord.dialCode || getCountryDialCode(partnerIso)
        ),
        partnerCity: partnerCityVal,
        city: partnerCityVal,
        area: matchedReg?.area || String(matchedDeliveryRider?.area || ""),
        photoUrl: matchedReg?.photoUrl || String(matchingDriver?.photo || matchedDeliveryRider?.photoUrl || ""),
        approvalStatus: currentStatus,
        autoVerified: Boolean(
          matchedReg?.autoVerified ?? matchingDriver?.autoVerified ?? parsedRecord.autoVerified
        ),
        autoVerifyCheckedAt: matchedReg?.autoVerifyCheckedAt || matchingDriver?.autoVerifyCheckedAt || parsedRecord.autoVerifyCheckedAt,
        ...reasonText ? { rejectReason: reasonText } : {},
        ...moreDocsNote ? { moreDocsRequestNote: moreDocsNote } : {},
        createdAt: parsedRecord.createdAt || matchedReg?.createdAtIso || String(
          matchingDriver?.createdAt || matchedDeliveryRider?.createdAtIso || (/* @__PURE__ */ new Date()).toISOString()
        )
      };
      if (currentStatus === "cancelled") {
        res.status(403).json({
          ok: false,
          approvalStatus: "cancelled",
          rejectReason: reasonText,
          rejectionReason: reasonText,
          partner: partnerPayload,
          error: `Your partner account registration was Cancelled by Admin.${reasonText ? ` Reason: ${reasonText}` : ""}`
        });
        return;
      }
      if (currentStatus === "blocked" || currentStatus === "suspended" || currentStatus === "rejected") {
        res.status(403).json({
          ok: false,
          approvalStatus: currentStatus,
          rejectReason: reasonText,
          rejectionReason: reasonText,
          partner: partnerPayload,
          error: `This partner account is ${currentStatus}.${reasonText ? ` Reason: ${reasonText}` : " Please contact Admin."}`
        });
        return;
      }
      if (matchingDriver) {
        db.prepare("UPDATE users SET isOnline = 1 WHERE id = ?").run(matchedId);
      }
      const updatedDriver = matchingDriver ? db.prepare("SELECT * FROM users WHERE id = ?").get(matchedId) : void 0;
      res.json({
        ok: true,
        partner: partnerPayload,
        user: updatedDriver ? { ...updatedDriver, isOnline: Boolean(updatedDriver.isOnline) } : partnerPayload
      });
    } catch (err) {
      console.error("Partner login error:", err);
      if (!res.headersSent) {
        res.status(500).json({ error: "Unable to log in right now. Please try again." });
      }
    }
  });
  app.post("/api/auth/partner-reset-lookup", (req, res) => {
    try {
      const body = req.body || {};
      const requestedService = normalizePartnerServiceKey(body.serviceId);
      const identifier = String(body.identifier || "").trim();
      const rawIdentifier = String(body.rawIdentifier || identifier).trim();
      const isEmail = identifier.includes("@");
      if (!identifier) {
        res.status(400).json({ error: "Please enter your mobile number or email." });
        return;
      }
      const found = findPartnerRecordForAuthServer({
        requestedService,
        identifier,
        rawIdentifier,
        countryCode: body.countryCode,
        dialCode: body.dialCode
      });
      if (found.wrongServiceError) {
        res.status(403).json({ error: found.wrongServiceError });
        return;
      }
      if (!found.matchedId) {
        res.status(404).json({
          error: `No ${requestedService === "delivery" ? "Delivery Boy" : "partner"} account found with this ${isEmail ? "email address" : "mobile number"}.`
        });
        return;
      }
      const countryIso = normalizeCountryIso(
        String(
          found.matchedRegSummary?.countryCode || found.matchedDeliveryRider?.countryCode || found.matchedDriverSummary?.countryCode || body.countryCode || "AE"
        )
      );
      const registeredPhone = String(
        found.matchedRegSummary?.phone || found.matchedDeliveryRider?.mobile || found.matchedDriverSummary?.phone || ""
      ).trim();
      res.json({
        ok: true,
        partnerId: found.matchedId,
        serviceId: found.matchedServiceId || requestedService,
        countryCode: countryIso,
        ...registeredPhone ? { registeredPhone } : {}
      });
    } catch (err) {
      console.error("Partner reset lookup error:", err);
      if (!res.headersSent) {
        res.status(500).json({ error: "Unable to look up partner account right now." });
      }
    }
  });
  app.post("/api/auth/partner-reset-password", (req, res) => {
    try {
      const body = req.body || {};
      const requestedService = normalizePartnerServiceKey(body.serviceId);
      const identifier = String(body.identifier || "").trim();
      const rawIdentifier = String(body.rawIdentifier || identifier).trim();
      const newPassword = String(body.newPassword || "");
      if (!identifier) {
        res.status(400).json({ error: "Please enter your mobile number or email." });
        return;
      }
      if (newPassword.length < 4) {
        res.status(400).json({ error: "New password must be at least 4 characters." });
        return;
      }
      const found = findPartnerRecordForAuthServer({
        requestedService,
        identifier,
        rawIdentifier,
        countryCode: body.countryCode,
        dialCode: body.dialCode
      });
      if (found.wrongServiceError) {
        res.status(403).json({ error: found.wrongServiceError });
        return;
      }
      const matchedId = found.matchedId;
      if (!matchedId) {
        res.status(404).json({ error: "No partner account found matching that mobile number or email." });
        return;
      }
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      const passwordHash = hashPartnerSecret(newPassword);
      db.prepare(`
        INSERT INTO partner_auth_credentials (userId, passwordHash, createdAt, updatedAt)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(userId) DO UPDATE SET passwordHash = excluded.passwordHash, updatedAt = excluded.updatedAt
      `).run(matchedId, passwordHash, nowIso, nowIso);
      res.json({ ok: true, partnerId: matchedId, serviceId: found.matchedServiceId });
    } catch (err) {
      console.error("Partner reset password error:", err);
      if (!res.headersSent) {
        res.status(500).json({ error: "Unable to reset password right now. Please try again." });
      }
    }
  });
  app.patch("/api/users/:id", (req, res) => {
    const { id } = req.params;
    const {
      name,
      email,
      phone,
      photo,
      countryCode,
      city,
      language,
      isOnline,
      currentLat,
      currentLng,
      vehicleType,
      vehicleLabel,
      plateNumber,
      vehiclePhoto
    } = req.body;
    const parsedLat = typeof currentLat === "number" && Number.isFinite(currentLat) ? currentLat : null;
    const parsedLng = typeof currentLng === "number" && Number.isFinite(currentLng) ? currentLng : null;
    const nextVehicleType = typeof vehicleType === "string" && VEHICLE_ORDER.includes(vehicleType) ? vehicleType : null;
    let nextVehicleLabel = typeof vehicleLabel === "string" && vehicleLabel.trim() ? vehicleLabel.trim() : null;
    if (nextVehicleType && !nextVehicleLabel) {
      const settings = getSettings();
      nextVehicleLabel = getResolvedVehicleSpec(nextVehicleType, settings.masterConfig?.vehiclePricing).shortName;
    }
    const cleanName = typeof name === "string" && name.trim() ? name.trim() : null;
    const cleanEmail = typeof email === "string" && email.trim() ? email.trim() : null;
    const cleanPhone = typeof phone === "string" && phone.trim() ? phone.trim() : null;
    const cleanPhoto = typeof photo === "string" && photo.trim() ? photo.trim() : null;
    db.prepare(`
      UPDATE users SET
        name = COALESCE(?, name),
        email = COALESCE(?, email),
        phone = COALESCE(?, phone),
        photo = COALESCE(?, photo),
        countryCode = CASE WHEN COALESCE(countryCode, '') = '' THEN COALESCE(?, countryCode) ELSE countryCode END,
        city = COALESCE(?, city),
        language = COALESCE(?, language),
        isOnline = COALESCE(?, isOnline),
        currentLat = COALESCE(?, currentLat),
        currentLng = COALESCE(?, currentLng),
        vehicleType = COALESCE(?, vehicleType),
        vehicleLabel = COALESCE(?, vehicleLabel),
        plateNumber = COALESCE(?, plateNumber),
        vehiclePhoto = COALESCE(?, vehiclePhoto)
      WHERE id = ?
    `).run(
      cleanName,
      cleanEmail,
      cleanPhone,
      cleanPhoto,
      countryCode ?? null,
      city ?? null,
      language ?? null,
      typeof isOnline === "boolean" ? isOnline ? 1 : 0 : null,
      parsedLat,
      parsedLng,
      nextVehicleType,
      nextVehicleLabel,
      typeof plateNumber === "string" && plateNumber.trim() ? plateNumber.trim() : null,
      typeof vehiclePhoto === "string" && vehiclePhoto.trim() ? vehiclePhoto.trim() : null,
      id
    );
    const updated = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
    if (updated && String(updated.role) === "customer") {
      if (cleanName || cleanPhoto) {
        db.prepare(
          "UPDATE orders SET customerName = COALESCE(?, customerName), customerPhoto = COALESCE(?, customerPhoto) WHERE customerId = ?"
        ).run(cleanName, cleanPhoto, id);
        if (cleanName) {
          db.prepare(
            "UPDATE chats SET senderName = ? WHERE senderRole = 'customer' AND (orderId IN (SELECT id FROM orders WHERE customerId = ?) OR orderId = 'SUPPORT')"
          ).run(cleanName, id);
        }
      }
      const custIso = normalizeCountryIso(String(updated.countryCode || "AE"));
      let custDocs = {};
      if (updated.customerDocsJson) {
        try {
          custDocs = JSON.parse(String(updated.customerDocsJson));
        } catch {
          custDocs = {};
        }
      }
      broadcastServerEvent("customer:approval-updated", {
        customer: {
          id: String(updated.id || id),
          name: String(updated.name || "Customer"),
          mobile: String(updated.phone || ""),
          phone: String(updated.phone || ""),
          email: updated.email ? String(updated.email) : "",
          photoUrl: updated.photo ? String(updated.photo) : "",
          countryCode: custIso,
          customerCountry: getCountryDisplayName(custIso),
          customerCountryCode: getCountryDialCode(custIso),
          city: updated.city ? String(updated.city) : "",
          walletBalance: Number(updated.walletBalance || 0),
          bonusBalance: Number(updated.bonusBalance || 0),
          referralCode: updated.referralCode ? String(updated.referralCode) : void 0,
          approvalStatus: String(updated.approvalStatus || "pending"),
          autoVerified: Boolean(updated.autoVerified),
          ...custDocs,
          rejectReason: updated.rejectionReason ? String(updated.rejectionReason) : void 0,
          approvedAt: updated.approvedAt ? String(updated.approvedAt) : void 0,
          createdAt: String(updated.createdAt || (/* @__PURE__ */ new Date()).toISOString())
        }
      });
    }
    res.json({ ok: true, user: updated ? { ...updated, isOnline: Boolean(updated.isOnline) } : null });
  });
  app.post("/api/notifications/:id/read", (req, res) => {
    db.prepare("UPDATE app_notifications SET readAt = ? WHERE id = ?").run((/* @__PURE__ */ new Date()).toISOString(), req.params.id);
    res.json({ ok: true });
  });
  app.post("/api/orders", async (req, res) => {
    const body = req.body;
    const customer = db.prepare("SELECT * FROM users WHERE id = ?").get(body.customerId || "u_cust_tariq");
    if (customer && (customer.approvalStatus === "rejected" || customer.approvalStatus === "blocked")) {
      res.status(403).json({ error: "Account restricted by Admin." });
      return;
    }
    let verifiedDistanceKm = Number(body.distanceKm) || 0;
    let verifiedDurationMins = Number(body.durationMins) || 0;
    let verifiedPickupLat = Number(body.pickupLat) || 24.4539;
    let verifiedPickupLng = Number(body.pickupLng) || 54.3773;
    let verifiedDropoffLat = Number(body.dropoffLat) || 25.4052;
    let verifiedDropoffLng = Number(body.dropoffLng) || 55.5136;
    let verifiedPolyline = body.encodedPolyline || "";
    if (body.pickup?.trim() && body.dropoff?.trim()) {
      try {
        const hasPinCoords = Number.isFinite(Number(body.pickupLat)) && Number.isFinite(Number(body.pickupLng)) && Number.isFinite(Number(body.dropoffLat)) && Number.isFinite(Number(body.dropoffLng));
        const routeCheck = await computeGoogleMapsRoute(
          body.pickup.trim(),
          body.dropoff.trim(),
          body.regionCode || String(customer?.countryCode || "ae"),
          hasPinCoords ? { lat: Number(body.pickupLat), lng: Number(body.pickupLng) } : void 0,
          hasPinCoords ? { lat: Number(body.dropoffLat), lng: Number(body.dropoffLng) } : void 0
        );
        if (!routeCheck.ok) {
          const failed = routeCheck;
          if (failed.quotaExceeded) {
            res.status(429).json({ error: failed.error, quotaExceeded: true });
            return;
          }
        } else {
          verifiedDistanceKm = routeCheck.distanceKm;
          verifiedDurationMins = routeCheck.durationMins;
          verifiedPickupLat = routeCheck.pickupCoords.lat;
          verifiedPickupLng = routeCheck.pickupCoords.lng;
          verifiedDropoffLat = routeCheck.dropoffCoords.lat;
          verifiedDropoffLng = routeCheck.dropoffCoords.lng;
          verifiedPolyline = routeCheck.encodedPolyline || verifiedPolyline;
        }
      } catch {
      }
    }
    if (!verifiedDistanceKm || verifiedDistanceKm <= 0) {
      res.status(400).json({ error: "Real Google Maps route distance is required before booking." });
      return;
    }
    const settings = getSettings();
    const vehicleCommRaw = settings.masterConfig?.vehicleCommissions?.[body.vehicleType];
    const commPct = clampCommPct(
      vehicleCommRaw !== void 0 && vehicleCommRaw !== null ? vehicleCommRaw : settings.commissionPct,
      18
    );
    const vatPct = Math.max(0, Math.min(100, Number(settings.masterConfig?.vatPct ?? 5)));
    const fare = calculateFareBreakdown(
      body.vehicleType,
      verifiedDistanceKm,
      vatPct,
      settings.masterConfig?.vehiclePricing
    );
    const adminCommission = Number((fare.totalAmount * commPct / 100).toFixed(2));
    const driverNet = Number((fare.totalAmount - adminCommission).toFixed(2));
    if (body.paymentMethod === "wallet") {
      const custBalTotal = Number(customer?.walletBalance || 0) + Number(customer?.bonusBalance || 0);
      if (custBalTotal < fare.totalAmount) {
        res.status(400).json({
          error: `Insufficient Smart Choice Wallet balance (${custBalTotal.toFixed(2)} AED). Add Funds or select Bank / Mobile / Card / Cash.`
        });
        return;
      }
    }
    const customerCountryIso = customer?.countryCode ? normalizeCountryIso(String(customer.countryCode)) : customer?.phone ? detectCountryIsoFromPhone(String(customer.phone)) || "AE" : "";
    const orderRegionCode = normalizeCountryIso(
      customerCountryIso || String(body.regionCode || "AE")
    ).toLowerCase();
    const orderCountryName = getCountryDisplayName(orderRegionCode);
    const pickupCity = extractCityFromText(body.pickup || "");
    const initialRadiusKm = getServiceRadiusKmServer("drive");
    if (verifiedDistanceKm > initialRadiusKm) {
      res.status(400).json({
        ok: false,
        outOfKmRange: true,
        maxRadiusKm: initialRadiusKm,
        error: `Route distance (${verifiedDistanceKm.toFixed(1)} KM) exceeds Admin's SMART DRIVE limit of ${initialRadiusKm} KM.`
      });
      return;
    }
    const dispatchMatch = findBestDriverWithRadiusExpansion({
      vehicleType: body.vehicleType,
      pickupLat: verifiedPickupLat,
      pickupLng: verifiedPickupLng,
      initialRadiusKm,
      countryCode: orderRegionCode,
      pickupCity,
      preferredDriverId: body.preferredDriverId
    });
    const driver = dispatchMatch?.driver;
    if (!driver) {
      res.status(404).json({
        ok: false,
        noPartnerAvailable: true,
        orderCountry: orderCountryName,
        maxRadiusKm: initialRadiusKm,
        error: `No online SMART DRIVE partner available within ${initialRadiusKm} KM range (${orderCountryName}).`
      });
      return;
    }
    const matchedRadiusKm = dispatchMatch?.matchedRadiusKm ?? initialRadiusKm;
    const driverDistanceKm = dispatchMatch?.driverDistanceKm ?? haversineDistanceKm(
      verifiedPickupLat,
      verifiedPickupLng,
      resolveDriverCoordinates(driver).lat,
      resolveDriverCoordinates(driver).lng
    );
    const orderNum = `SD-${Math.floor(984300 + Math.random() * 9e3)}`;
    const nowTime = (/* @__PURE__ */ new Date()).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const etaTime = new Date(Date.now() + Math.max(1, verifiedDurationMins) * 6e4).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit"
    });
    const createdAtIso = (/* @__PURE__ */ new Date()).toISOString();
    const newOrder = {
      id: orderNum,
      invoiceNo: `INV-${orderNum}`,
      customerId: body.customerId || "u_cust_tariq",
      customerName: body.customerName || "Tariq Mansoori",
      driverId: String(driver.id),
      driverName: String(driver.name || "Driver"),
      vehicleType: body.vehicleType,
      vehicleLabel: fare.spec.shortName,
      plateNumber: String(driver.plateNumber || "48210 AD"),
      pickup: body.pickup,
      dropoff: body.dropoff,
      pickupLat: verifiedPickupLat,
      pickupLng: verifiedPickupLng,
      dropoffLat: verifiedDropoffLat,
      dropoffLng: verifiedDropoffLng,
      distanceKm: fare.distanceKm,
      durationMins: Math.max(1, verifiedDurationMins),
      encodedPolyline: verifiedPolyline,
      regionCode: orderRegionCode,
      // Settlement & commission deduction ONLY occur AFTER ride completion / receipt
      autoSettled: 0,
      baseFare: fare.baseFare,
      distanceCharge: fare.distanceCharge,
      vatPct: fare.vatPct,
      vatAmount: fare.vatAmount,
      totalAmount: fare.totalAmount,
      adminCommissionPct: commPct,
      adminCommission,
      driverNet,
      paymentMethod: body.paymentMethod,
      paymentLabel: body.paymentLabel,
      status: "pending",
      pickupPhoto: "",
      deliveryPhoto: "",
      customerSignature: "",
      rating: 0,
      startTime: nowTime,
      endTime: etaTime,
      createdAt: createdAtIso,
      searchRadiusKm: initialRadiusKm,
      matchedRadiusKm,
      driverDistanceKm,
      rejectedDriverIds: "[]",
      lastDispatchedAt: createdAtIso
    };
    db.prepare(`
      INSERT INTO orders (
        id, invoiceNo, customerId, customerName, driverId, driverName,
        vehicleType, vehicleLabel, plateNumber, pickup, dropoff,
        pickupLat, pickupLng, dropoffLat, dropoffLng, distanceKm, durationMins, encodedPolyline,
        regionCode, autoSettled,
        baseFare, distanceCharge, vatPct, vatAmount, totalAmount, adminCommissionPct,
        adminCommission, driverNet, paymentMethod, paymentLabel, status,
        pickupPhoto, deliveryPhoto, customerSignature, rating, startTime, endTime, createdAt,
        searchRadiusKm, matchedRadiusKm, driverDistanceKm, rejectedDriverIds, lastDispatchedAt
      ) VALUES (
        @id, @invoiceNo, @customerId, @customerName, @driverId, @driverName,
        @vehicleType, @vehicleLabel, @plateNumber, @pickup, @dropoff,
        @pickupLat, @pickupLng, @dropoffLat, @dropoffLng, @distanceKm, @durationMins, @encodedPolyline,
        @regionCode, @autoSettled,
        @baseFare, @distanceCharge, @vatPct, @vatAmount, @totalAmount, @adminCommissionPct,
        @adminCommission, @driverNet, @paymentMethod, @paymentLabel, @status,
        @pickupPhoto, @deliveryPhoto, @customerSignature, @rating, @startTime, @endTime, @createdAt,
        @searchRadiusKm, @matchedRadiusKm, @driverDistanceKm, @rejectedDriverIds, @lastDispatchedAt
      )
    `).run(newOrder);
    if (body.paymentMethod === "wallet") {
      const curWal = Number(customer?.walletBalance || 0);
      const curBon = Number(customer?.bonusBalance || 0);
      let nextWal = curWal;
      let nextBon = curBon;
      if (nextWal >= fare.totalAmount) {
        nextWal = Number((nextWal - fare.totalAmount).toFixed(2));
      } else {
        const rem = Number((fare.totalAmount - nextWal).toFixed(2));
        nextWal = 0;
        nextBon = Math.max(0, Number((nextBon - rem).toFixed(2)));
      }
      db.prepare("UPDATE users SET walletBalance = ?, bonusBalance = ? WHERE id = ?").run(
        nextWal,
        nextBon,
        newOrder.customerId
      );
      db.prepare(`
        INSERT INTO wallet_transactions (id, userId, roleScope, txType, title, subtitle, amountAed, amountText, status, bank, iban, orderId, iconName, isPositive, createdAt)
        VALUES (?, ?, 'customer', 'Payment Sent To Provider', ?, ?, ?, ?, 'Balance MINUS', 'Smart Choice Wallet', 'Customer Wallet', ?, 'north_east', 0, ?)
      `).run(
        `tx_cpay_${Date.now()}`,
        newOrder.customerId,
        `Payment Sent To Provider \xB7 Order #${newOrder.id}`,
        `Paid from Customer Wallet \u2192 Admin Company Account (${newOrder.driverName})`,
        fare.totalAmount,
        `- ${fare.totalAmount.toFixed(2)} AED`,
        newOrder.id,
        createdAtIso
      );
    } else if (body.paymentMethod !== "cash") {
      db.prepare(`
        INSERT INTO wallet_transactions (id, userId, roleScope, txType, title, subtitle, amountAed, amountText, status, bank, iban, orderId, iconName, isPositive, createdAt)
        VALUES (?, ?, 'customer', 'External Payment', ?, ?, ?, ?, 'Wallet Unchanged', ?, 'Admin Company Account', ?, 'account_balance', 0, ?)
      `).run(
        `tx_cext_${Date.now()}`,
        newOrder.customerId,
        `Payment Sent To Provider \xB7 Order #${newOrder.id}`,
        `${newOrder.paymentLabel || body.paymentMethod} \u2192 Admin Company Account \xB7 Wallet Unchanged`,
        fare.totalAmount,
        `${fare.totalAmount.toFixed(2)} AED`,
        String(body.paymentMethod || "Bank / Card"),
        newOrder.id,
        createdAtIso
      );
    }
    upsertGlobalAutoTransactionForOrder(newOrder, "Pending");
    const driverAlertStatus = await notifyDriverNewOrderOffAppAndLive({
      driver,
      order: newOrder,
      settings
    });
    res.json({
      ok: true,
      order: serializeOrderRow(newOrder),
      driverAlertStatus,
      dispatchInfo: {
        initialRadiusKm,
        matchedRadiusKm,
        driverDistanceKm,
        autoExpanded: matchedRadiusKm > initialRadiusKm,
        searchSteps: dispatchMatch?.searchSteps || [initialRadiusKm]
      }
    });
  });
  app.patch("/api/orders/:id", async (req, res) => {
    const { id } = req.params;
    const {
      action,
      driverId: bodyDriverId,
      driverName: bodyDriverName,
      status,
      pickupPhoto,
      deliveryPhoto,
      customerSignature,
      rating,
      reviewText,
      ratedAtIso,
      paymentMethod,
      paymentLabel,
      flowStageIndex,
      flowStageLabel,
      collectedPaymentType,
      paymentClearStatus,
      collectedByPartnerName
    } = req.body;
    const existing = db.prepare("SELECT * FROM orders WHERE id = ?").get(id);
    if (!existing) {
      res.status(404).json({ error: "Order not found" });
      return;
    }
    const decliningDriverId = bodyDriverId;
    if (action !== "driver_decline" && (status === "accepted" || status === "in_transit") && existing.status !== "accepted" && existing.status !== "in_transit" && existing.status !== "completed") {
      const claimingDriverId = String(bodyDriverId || existing.driverId || "").trim();
      const activeLock = hasPartnerActiveRideOrderServer(claimingDriverId, id);
      if (activeLock.hasActive) {
        res.status(409).json({
          ok: false,
          code: "ACTIVE_ORDER_IN_PROGRESS",
          activeOrderId: activeLock.activeOrderId,
          error: `${SINGLE_ACTIVE_ORDER_LOCK_ERROR_SERVER} (Active #${activeLock.activeOrderId})`
        });
        return;
      }
    }
    if (action === "driver_decline") {
      const prevRejected = parseRejectedDriverIds(existing.rejectedDriverIds);
      const rejectId = String(decliningDriverId || existing.driverId || "");
      const nextRejected = rejectId && !prevRejected.includes(rejectId) ? [...prevRejected, rejectId] : prevRejected;
      const settings = getSettings();
      const baseRadiusKm = clampSearchRadiusKm(
        existing.searchRadiusKm ?? settings.masterConfig?.driverSearchRadiusKm,
        20
      );
      const nextMatch = findBestDriverWithRadiusExpansion({
        vehicleType: String(existing.vehicleType),
        pickupLat: Number(existing.pickupLat) || 25.2048,
        pickupLng: Number(existing.pickupLng) || 55.2708,
        initialRadiusKm: baseRadiusKm,
        countryCode: String(existing.regionCode || "ae"),
        pickupCity: extractCityFromText(String(existing.pickup || "")),
        excludeDriverIds: nextRejected
      });
      if (nextMatch) {
        const nowDispatchIso = (/* @__PURE__ */ new Date()).toISOString();
        db.prepare(`
          UPDATE orders SET
            driverId = ?,
            driverName = ?,
            plateNumber = ?,
            matchedRadiusKm = ?,
            driverDistanceKm = ?,
            rejectedDriverIds = ?,
            lastDispatchedAt = ?,
            status = 'pending'
          WHERE id = ?
        `).run(
          String(nextMatch.driver.id),
          String(nextMatch.driver.name || "Driver"),
          String(nextMatch.driver.plateNumber || "48210 AD"),
          nextMatch.matchedRadiusKm,
          nextMatch.driverDistanceKm,
          JSON.stringify(nextRejected),
          nowDispatchIso,
          id
        );
        const reassigned = db.prepare("SELECT * FROM orders WHERE id = ?").get(id);
        const driverAlertStatus = await notifyDriverNewOrderOffAppAndLive({
          driver: nextMatch.driver,
          order: reassigned,
          settings
        });
        res.json({
          ok: true,
          reassigned: true,
          driverAlertStatus,
          order: serializeOrderRow(reassigned)
        });
        return;
      }
      db.prepare("UPDATE orders SET status = 'cancelled', rejectedDriverIds = ? WHERE id = ?").run(
        JSON.stringify(nextRejected),
        id
      );
      const cancelledOrder = db.prepare("SELECT * FROM orders WHERE id = ?").get(id);
      broadcastServerEvent("order:updated", { order: serializeOrderRow(cancelledOrder) });
      res.json({
        ok: true,
        reassigned: false,
        order: serializeOrderRow(cancelledOrder)
      });
      return;
    }
    const normalizedPayTypeUpper = typeof collectedPaymentType === "string" ? collectedPaymentType.toUpperCase() : "";
    const derivedPaymentMethod = paymentMethod ?? (normalizedPayTypeUpper === "CASH" ? "cash" : normalizedPayTypeUpper === "CARD" ? "card" : normalizedPayTypeUpper === "ONLINE" ? "wallet" : void 0);
    const derivedPaymentLabel = paymentLabel ?? (normalizedPayTypeUpper === "CASH" ? "Cash Collected" : normalizedPayTypeUpper === "CARD" ? "Card Collected" : normalizedPayTypeUpper === "ONLINE" ? "Online Paid" : void 0);
    const normalizedRating = typeof rating === "number" && Number.isFinite(rating) && rating >= 1 && rating <= 5 ? Math.round(rating) : void 0;
    const normalizedReviewText = typeof reviewText === "string" ? reviewText.trim().slice(0, 500) : void 0;
    const normalizedRatedAtIso = typeof ratedAtIso === "string" && ratedAtIso.trim() ? ratedAtIso.trim().slice(0, 48) : normalizedRating !== void 0 ? (/* @__PURE__ */ new Date()).toISOString() : void 0;
    db.prepare(`
      UPDATE orders SET
        status = COALESCE(?, status),
        driverId = COALESCE(?, driverId),
        driverName = COALESCE(?, driverName),
        pickupPhoto = COALESCE(?, pickupPhoto),
        deliveryPhoto = COALESCE(?, deliveryPhoto),
        customerSignature = COALESCE(?, customerSignature),
        rating = COALESCE(?, rating),
        reviewText = COALESCE(?, reviewText),
        ratedAtIso = COALESCE(?, ratedAtIso),
        paymentMethod = COALESCE(?, paymentMethod),
        paymentLabel = COALESCE(?, paymentLabel)
      WHERE id = ?
    `).run(
      status ?? null,
      typeof bodyDriverId === "string" && bodyDriverId.trim() ? bodyDriverId.trim() : null,
      typeof bodyDriverName === "string" && bodyDriverName.trim() ? bodyDriverName.trim() : null,
      pickupPhoto ?? null,
      deliveryPhoto ?? null,
      customerSignature ?? null,
      normalizedRating ?? null,
      normalizedReviewText !== void 0 ? normalizedReviewText : null,
      normalizedRatedAtIso ?? null,
      derivedPaymentMethod ?? null,
      derivedPaymentLabel ?? null,
      id
    );
    if (normalizedRating !== void 0 && existing.driverId) {
      const driverIdStr = String(existing.driverId);
      const stats = db.prepare("SELECT AVG(rating) as avgRating, COUNT(*) as cnt FROM orders WHERE driverId = ? AND rating > 0").get(driverIdStr);
      if (stats && typeof stats.avgRating === "number" && Number(stats.cnt || 0) > 0) {
        db.prepare("UPDATE users SET rating = ? WHERE id = ?").run(
          Number(stats.avgRating.toFixed(2)),
          driverIdStr
        );
      }
    }
    let bonusUnlocked = false;
    if (status === "completed" && existing.status !== "completed") {
      const driverId = String(existing.driverId);
      const drv = db.prepare("SELECT * FROM users WHERE id = ?").get(driverId);
      if (drv) {
        const settings = getSettings();
        const targetTrips = Math.max(1, Number(settings.masterConfig?.targetTrips ?? 10));
        const targetBonusAed = Math.max(0, Number(settings.masterConfig?.targetBonusAed ?? 100));
        const driverNet = Number(existing.driverNet);
        const totalAmt = Number(existing.totalAmount);
        const effectivePayMethod = String(derivedPaymentMethod || existing.paymentMethod || "card").toLowerCase();
        const isCash = effectivePayMethod === "cash";
        const isWallet = effectivePayMethod === "wallet";
        const alreadyAutoSettled = Boolean(existing.autoSettled);
        const autoRoutingOn = settings.masterConfig?.autoPaymentRoutingEnabled !== false;
        const nextProgress = Number(drv.tripBonusProgress || 0) + 1;
        const hitTarget = nextProgress >= targetTrips;
        const bonusAward = hitTarget ? targetBonusAed : 0;
        bonusUnlocked = hitTarget;
        const shouldSettleNow = !isCash && !alreadyAutoSettled && autoRoutingOn;
        const adminComm = Math.max(0, Number(existing.adminCommission || 0));
        const currentCompanyDue = Math.max(0, Number(drv.companyDue || 0));
        const autoCutCompanyAmt = shouldSettleNow ? Number(Math.min(currentCompanyDue, driverNet).toFixed(2)) : 0;
        const walletDelta = shouldSettleNow ? Number(Math.max(0, driverNet - autoCutCompanyAmt).toFixed(2)) : 0;
        const companyDueIncrease = isCash ? adminComm : 0;
        db.prepare(`
          UPDATE users SET
            walletBalance = walletBalance + ? + ?,
            todayEarning = todayEarning + ?,
            weekEarning = weekEarning + ?,
            completedTrips = completedTrips + 1,
            tripBonusProgress = ?,
            bonusBalance = bonusBalance + ?,
            cashInHand = cashInHand + ?,
            companyDue = MAX(0, COALESCE(companyDue, 0) + ? - ?),
            totalCompanyDeducted = COALESCE(totalCompanyDeducted, 0) + ?,
            cashTotal = cashTotal + ?,
            cardTotal = cardTotal + ?,
            walletTotal = walletTotal + ?
          WHERE id = ?
        `).run(
          walletDelta,
          bonusAward,
          driverNet,
          driverNet,
          hitTarget ? 0 : nextProgress,
          bonusAward,
          isCash ? totalAmt : 0,
          companyDueIncrease,
          autoCutCompanyAmt,
          autoCutCompanyAmt,
          isCash ? totalAmt : 0,
          !isCash && !isWallet ? totalAmt : 0,
          isWallet ? totalAmt : 0,
          driverId
        );
        if (!alreadyAutoSettled && (isCash || autoRoutingOn)) {
          db.prepare(`
            INSERT INTO wallet_transactions (id, userId, roleScope, txType, title, subtitle, amountAed, amountText, status, bank, iban, orderId, iconName, isPositive, createdAt)
            VALUES (?, ?, 'driver', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
          `).run(
            `tx_ord_${Date.now()}`,
            driverId,
            isCash ? "Cash Payment" : "Trip Earning",
            isCash ? `Cash Collected \xB7 Order #${id}` : `Trip Earning \xB7 Order #${id}`,
            isCash ? `${existing.pickup} \u279C ${existing.dropoff} \xB7 Company Balance +${adminComm.toFixed(2)} AED` : autoCutCompanyAmt > 0 ? `${existing.pickup} \u279C ${existing.dropoff} \xB7 Auto-Cut -${autoCutCompanyAmt.toFixed(2)} AED` : `${existing.pickup} \u279C ${existing.dropoff}`,
            isCash ? totalAmt : walletDelta,
            `+ ${(isCash ? totalAmt : walletDelta).toFixed(2)} AED`,
            isCash ? "Cash In Hand" : "Paid",
            isCash ? "Cash" : "Admin Global Account",
            isCash ? "Hand Cash" : "Driver Wallet",
            id,
            isCash ? "payments" : "local_shipping",
            (/* @__PURE__ */ new Date()).toISOString()
          );
          if (autoCutCompanyAmt > 0) {
            db.prepare(`
              INSERT INTO wallet_transactions (id, userId, roleScope, txType, title, subtitle, amountAed, amountText, status, bank, iban, orderId, iconName, isPositive, createdAt)
              VALUES (?, ?, 'driver', 'Cash Payment', ?, ?, ?, ?, 'Auto Deducted', 'Company Balance Auto-Cut', 'HQ', ?, 'verified', 0, ?)
            `).run(
              `tx_cut_${Date.now()}_c`,
              driverId,
              `Company Balance Auto-Cut \xB7 Order #${id}`,
              `Automatically deducted from trip #${id} payout`,
              autoCutCompanyAmt,
              `- ${autoCutCompanyAmt.toFixed(2)} AED`,
              id,
              (/* @__PURE__ */ new Date()).toISOString()
            );
          }
        }
        const settledFlag = isCash || alreadyAutoSettled || autoRoutingOn ? 1 : 0;
        db.prepare("UPDATE orders SET autoSettled = ? WHERE id = ?").run(settledFlag, id);
        const refreshedOrder = db.prepare("SELECT * FROM orders WHERE id = ?").get(id);
        upsertGlobalAutoTransactionForOrder(refreshedOrder, settledFlag ? "Success" : "Pending");
        if (hitTarget && bonusAward > 0) {
          db.prepare(`
            INSERT INTO wallet_transactions (id, userId, roleScope, txType, title, subtitle, amountAed, amountText, status, bank, iban, orderId, iconName, isPositive, createdAt)
            VALUES (?, ?, 'driver', 'Bonus', 'Weekly Target Bonus Unlocked', ?, ?, ?, 'Bonus Paid', 'SMART DRIVE', 'Driver Wallet', NULL, 'card_giftcard', 1, ?)
          `).run(
            `tx_bon_${Date.now()}`,
            driverId,
            `Completed ${targetTrips} Trips Target`,
            bonusAward,
            `+ ${bonusAward.toFixed(2)} AED`,
            (/* @__PURE__ */ new Date()).toISOString()
          );
        }
      }
    }
    const updated = db.prepare("SELECT * FROM orders WHERE id = ?").get(id);
    const serialized = serializeOrderRow(updated);
    broadcastServerEvent("order:updated", { order: serialized });
    mirrorSmartDriveOrderToServiceOrders(updated, "updated", {
      flowStageIndex: typeof flowStageIndex === "number" && Number.isFinite(flowStageIndex) ? flowStageIndex : void 0,
      flowStageLabel: typeof flowStageLabel === "string" ? flowStageLabel : void 0,
      collectedPaymentType: typeof collectedPaymentType === "string" ? collectedPaymentType : void 0,
      paymentClearStatus: typeof paymentClearStatus === "string" ? paymentClearStatus : void 0,
      collectedByPartnerName: typeof collectedByPartnerName === "string" ? collectedByPartnerName : void 0
    });
    res.json({ ok: true, order: serialized, bonusUnlocked });
  });
  app.get("/api/service-orders", (req, res) => {
    const filterCountry = typeof req.query.countryCode === "string" && req.query.countryCode.trim() ? normalizeCountryIso(req.query.countryCode) : "";
    const rows = db.prepare("SELECT recordJson, metaJson FROM service_orders ORDER BY updatedAtIso DESC, createdAtIso DESC LIMIT 300").all();
    const items = rows.map((r) => {
      try {
        const parsedOrder = JSON.parse(r.recordJson);
        const orderCc = normalizeCountryIso(String(parsedOrder.countryCode || "AE"));
        if (filterCountry && !isSameCountry(orderCc, filterCountry)) {
          return null;
        }
        return {
          order: {
            ...parsedOrder,
            countryCode: orderCc,
            orderCountry: parsedOrder.orderCountry || getCountryDisplayName(orderCc)
          },
          meta: r.metaJson ? JSON.parse(r.metaJson) : void 0
        };
      } catch {
        return null;
      }
    }).filter((x) => x !== null);
    res.json({ ok: true, items });
  });
  app.post("/api/service-orders", (req, res) => {
    const { order, meta } = req.body;
    if (!order || !order.id || !order.serviceId) {
      res.status(400).json({ error: "order.id and order.serviceId are required." });
      return;
    }
    const id = String(order.id);
    const serviceId = String(order.serviceId);
    const rawServiceId = String(order.rawServiceId || serviceId);
    const orderCc = normalizeCountryIso(String(order.countryCode || "AE"));
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const createdAtIso = String(order.createdAtIso || nowIso);
    const orderCityStr = String(
      order.orderCity || extractCityFromText(String(order.customerAddress || "")) || ""
    );
    const requestedVeh = String(
      order.vehicleType || (typeof meta?.vehicleType === "string" ? meta.vehicleType : "") || ""
    );
    const orderWithCountry = {
      ...order,
      countryCode: orderCc,
      orderCountry: order.orderCountry || getCountryDisplayName(orderCc),
      orderCity: orderCityStr,
      ...requestedVeh ? { vehicleType: requestedVeh } : {},
      lastDispatchedAtIso: String(order.lastDispatchedAtIso || nowIso),
      rejectedPartnerIds: Array.isArray(order.rejectedPartnerIds) ? order.rejectedPartnerIds : []
    };
    const pid = String(orderWithCountry.partnerId || "").trim();
    const isPlaceholderPid = isPlaceholderPartnerIdServer(pid);
    const hasSellerOverride = Boolean(orderWithCountry.sellerCustomerId);
    if (!hasSellerOverride) {
      let explicitValid = false;
      if (!isPlaceholderPid) {
        const regRow = db.prepare("SELECT * FROM partner_registrations WHERE id = ?").get(pid);
        const usrRow = db.prepare("SELECT * FROM users WHERE id = ?").get(pid);
        const partnerCc = String(regRow?.countryCode || usrRow?.countryCode || "");
        if (partnerCc && !isSameCountry(partnerCc, orderCc)) {
          res.status(400).json({
            ok: false,
            noPartnerAvailable: true,
            error: getNoPartnerAvailableMessage(orderCc)
          });
          return;
        }
        if (regRow || usrRow) {
          let rec = {};
          try {
            rec = regRow?.recordJson ? JSON.parse(String(regRow.recordJson)) : {};
          } catch {
            rec = {};
          }
          const pOnline = usrRow ? Boolean(usrRow.isOnline) : rec.isOnline === true;
          const pApproved = String(usrRow?.approvalStatus || regRow?.approvalStatus || "").toLowerCase() === "approved";
          const pSvc = normalizeServiceKeyServer(
            String(regRow?.originalServiceId || regRow?.serviceId || rec.originalServiceId || rec.serviceId || rawServiceId)
          );
          const rpObj = rec.registrationProfile || {};
          const rpTaxi = rpObj.taxiDetails || {};
          const rpDrive = rpObj.driveDetails || {};
          const rpDel = rpObj.deliveryDetails || {};
          const rpHome = rpObj.homeServiceDetails || {};
          const rpSkills = Array.isArray(rpHome.skills) ? rpHome.skills.map((s) => String(s || "").trim()).filter(Boolean) : [];
          const pVeh = String(
            rec.vehicleType || rec.vehicleDetails?.vehicleType || rpDel.vehicleType || rpTaxi.carModel || rpDrive.vehicleType || usrRow?.vehicleType || ""
          );
          const pSpec = [...rpSkills, String(regRow?.specialty || rec.specialty || "")].filter(Boolean).join(", ");
          const targetSvc = normalizeServiceKeyServer(rawServiceId);
          const maxRadiusKm = getServiceRadiusKmServer(targetSvc);
          const isRideBusy = (targetSvc === "taxi" || targetSvc === "drive") && hasPartnerActiveRideOrderServer(pid, id).hasActive;
          const isVehicleSvc = targetSvc === "drive" || targetSvc === "taxi" || targetSvc === "delivery";
          const orderSpecHint = String(orderWithCountry.category || orderWithCountry.summary || "");
          const skillMatches = targetSvc !== "homeservices" || !pSpec || !orderSpecHint || homeServiceSkillsMatchServer(pSpec, orderSpecHint);
          const orderCoordsForCheck = typeof orderWithCountry.customerLat === "number" && Number.isFinite(orderWithCountry.customerLat) && typeof orderWithCountry.customerLng === "number" && Number.isFinite(orderWithCountry.customerLng) ? { lat: orderWithCountry.customerLat, lng: orderWithCountry.customerLng } : resolveCityCoordinates(orderCityStr, orderCc.toLowerCase());
          const pCoordsForCheck = resolveDriverCoordinates({
            currentLat: rec.currentLat ?? usrRow?.currentLat,
            currentLng: rec.currentLng ?? usrRow?.currentLng,
            city: String(regRow?.city || usrRow?.city || ""),
            countryCode: partnerCc || orderCc
          });
          const explicitDistKm = haversineDistanceKm(
            orderCoordsForCheck.lat,
            orderCoordsForCheck.lng,
            pCoordsForCheck.lat,
            pCoordsForCheck.lng
          );
          explicitValid = !isRideBusy && pOnline && pApproved && explicitDistKm <= maxRadiusKm && skillMatches && (!targetSvc || !pSvc || pSvc === targetSvc) && (!isVehicleSvc || !requestedVeh || vehiclesStrictlyMatchServer(requestedVeh, pVeh, targetSvc, pSvc || targetSvc));
        }
      }
      if (!explicitValid) {
        const serverBest = findBestServicePartner({
          serviceId,
          rawServiceId,
          countryCode: orderCc,
          city: orderCityStr,
          address: String(orderWithCountry.customerAddress || ""),
          customerLat: typeof orderWithCountry.customerLat === "number" ? orderWithCountry.customerLat : void 0,
          customerLng: typeof orderWithCountry.customerLng === "number" ? orderWithCountry.customerLng : void 0,
          maxRadiusKm: getServiceRadiusKmServer(rawServiceId || serviceId),
          vehicleType: requestedVeh,
          specialtyHint: String(orderWithCountry.category || orderWithCountry.summary || ""),
          preferredPartnerId: isPlaceholderPid ? void 0 : pid,
          excludePartnerIds: Array.isArray(orderWithCountry.rejectedPartnerIds) ? orderWithCountry.rejectedPartnerIds.map(String) : []
        });
        if (serverBest) {
          orderWithCountry.partnerId = serverBest.id;
          orderWithCountry.partnerName = serverBest.name;
          if (serverBest.vehicleType && !orderWithCountry.vehicleType) {
            orderWithCountry.vehicleType = serverBest.vehicleType;
          }
          if (serverBest.plateNumber && !orderWithCountry.plateNumber) {
            orderWithCountry.plateNumber = serverBest.plateNumber;
          }
        } else {
          orderWithCountry.partnerId = "";
        }
      }
    }
    const effectiveSvcKey = String(rawServiceId || serviceId || "").trim().toLowerCase();
    const has30sAlertWindow = effectiveSvcKey === "homeservices" || effectiveSvcKey === "taxi" || effectiveSvcKey === "drive" || effectiveSvcKey === "spa";
    if (!orderWithCountry.lastDispatchedAtIso) {
      orderWithCountry.lastDispatchedAtIso = nowIso;
    }
    if (has30sAlertWindow && !orderWithCountry.acceptDeadlineIso) {
      orderWithCountry.acceptDeadlineIso = new Date(Date.now() + 3e4).toISOString();
    }
    const existing = db.prepare("SELECT id FROM service_orders WHERE id = ?").get(id);
    db.prepare(`
      INSERT INTO service_orders (
        id, serviceId, rawServiceId, partnerId, partnerName, customerName,
        countryCode, bookingStatus, flowStageIndex, recordJson, metaJson, createdAtIso, updatedAtIso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        serviceId = excluded.serviceId,
        rawServiceId = excluded.rawServiceId,
        partnerId = excluded.partnerId,
        partnerName = excluded.partnerName,
        customerName = excluded.customerName,
        countryCode = excluded.countryCode,
        bookingStatus = excluded.bookingStatus,
        flowStageIndex = excluded.flowStageIndex,
        recordJson = excluded.recordJson,
        metaJson = COALESCE(excluded.metaJson, service_orders.metaJson),
        updatedAtIso = excluded.updatedAtIso
    `).run(
      id,
      serviceId,
      rawServiceId,
      orderWithCountry.partnerId ? String(orderWithCountry.partnerId) : null,
      orderWithCountry.partnerName ? String(orderWithCountry.partnerName) : null,
      String(orderWithCountry.customerName || "Customer"),
      orderCc,
      String(orderWithCountry.bookingStatus || "pending"),
      Number(orderWithCountry.flowStageIndex || 0),
      JSON.stringify(orderWithCountry),
      meta ? JSON.stringify(meta) : null,
      createdAtIso,
      nowIso
    );
    const eventName = existing ? "service-order:updated" : "service-order:created";
    broadcastServerEvent(eventName, { order: orderWithCountry, meta });
    if (!existing && String(orderWithCountry.bookingStatus || "pending").toLowerCase() === "pending") {
      void dispatchHighPriorityOrderPushToPartners(orderWithCountry);
      void dispatchOrderWhatsAppToMatchingPartners(orderWithCountry);
    }
    try {
      upsertOrderGroupChatRoomServer({
        orderId: id,
        serviceId,
        customerName: String(orderWithCountry.customerName || "Customer"),
        customerPhone: orderWithCountry.customerPhone ? String(orderWithCountry.customerPhone) : void 0,
        customerPhoto: orderWithCountry.customerPhoto ? String(orderWithCountry.customerPhoto) : void 0,
        partnerId: orderWithCountry.partnerId ? String(orderWithCountry.partnerId) : void 0,
        partnerName: orderWithCountry.partnerName ? String(orderWithCountry.partnerName) : void 0,
        riderId: orderWithCountry.assignedRiderId ? String(orderWithCountry.assignedRiderId) : void 0,
        riderName: orderWithCountry.assignedRiderName ? String(orderWithCountry.assignedRiderName) : void 0,
        riderMobile: orderWithCountry.assignedRiderMobile ? String(orderWithCountry.assignedRiderMobile) : void 0,
        orderSummary: String(orderWithCountry.summary || "Order"),
        orderStatus: String(orderWithCountry.flowStageLabel || orderWithCountry.bookingStatus || "Order Placed"),
        countryCode: orderCc,
        createdAtIso
      });
    } catch {
    }
    const partnerAcceptedOrProgressed = Number(orderWithCountry.flowStageIndex || 0) >= 1 || orderWithCountry.bookingStatus === "accepted" || orderWithCountry.bookingStatus === "in_progress";
    if ((serviceId === "eats" || serviceId === "mart" || serviceId === "marketplace") && orderWithCountry.fulfillmentType !== "pickup" && orderWithCountry.bookingStatus !== "completed" && orderWithCountry.bookingStatus !== "cancelled" && partnerAcceptedOrProgressed) {
      try {
        ensureDeliveryDispatchFromServiceOrderServer(orderWithCountry);
      } catch {
      }
    }
    res.json({ ok: true, order: orderWithCountry, eventName });
  });
  app.patch("/api/service-orders/:id", (req, res) => {
    const { id } = req.params;
    const { order, meta, action, partnerId: actionPartnerId } = req.body;
    const existingRow = db.prepare("SELECT * FROM service_orders WHERE id = ?").get(id);
    if (!existingRow && !order) {
      res.status(404).json({ error: "Service order not found." });
      return;
    }
    let mergedOrder = {};
    if (existingRow?.recordJson) {
      try {
        mergedOrder = JSON.parse(existingRow.recordJson);
      } catch {
        mergedOrder = {};
      }
    }
    if (order) {
      mergedOrder = { ...mergedOrder, ...order, id };
    }
    let mergedMeta = meta;
    if (!mergedMeta && existingRow?.metaJson) {
      try {
        mergedMeta = JSON.parse(existingRow.metaJson);
      } catch {
        mergedMeta = void 0;
      }
    }
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const createdAtIso = String(mergedOrder.createdAtIso || existingRow?.createdAtIso || nowIso);
    let reassignedFlag;
    if (action === "partner_decline") {
      const declineId = String(actionPartnerId || mergedOrder.partnerId || "").trim();
      const bodyRejected = Array.isArray(req.body?.rejectedPartnerIds) ? (req.body.rejectedPartnerIds || []).map((x) => String(x).trim()).filter(Boolean) : [];
      const prevRejected = Array.isArray(mergedOrder.rejectedPartnerIds) ? mergedOrder.rejectedPartnerIds.map((x) => String(x).trim()).filter(Boolean) : [];
      const nextRejected = Array.from(
        /* @__PURE__ */ new Set([...prevRejected, ...bodyRejected, ...declineId ? [declineId] : []])
      );
      mergedOrder.rejectedPartnerIds = nextRejected;
      mergedOrder.bookingStatus = "pending";
      mergedOrder.flowStageIndex = 0;
      mergedOrder.lastDispatchedAtIso = nowIso;
      mergedOrder.acceptDeadlineIso = new Date(Date.now() + 3e4).toISOString();
      const nextBest = findBestServicePartner({
        serviceId: String(mergedOrder.serviceId || "eats"),
        rawServiceId: String(mergedOrder.rawServiceId || mergedOrder.serviceId || "eats"),
        countryCode: String(mergedOrder.countryCode || "AE"),
        city: String(mergedOrder.orderCity || ""),
        address: String(mergedOrder.customerAddress || ""),
        customerLat: typeof mergedOrder.customerLat === "number" ? mergedOrder.customerLat : void 0,
        customerLng: typeof mergedOrder.customerLng === "number" ? mergedOrder.customerLng : void 0,
        maxRadiusKm: getServiceRadiusKmServer(String(mergedOrder.rawServiceId || mergedOrder.serviceId || "eats")),
        vehicleType: typeof mergedOrder.vehicleType === "string" ? mergedOrder.vehicleType : void 0,
        specialtyHint: String(mergedOrder.category || mergedOrder.summary || ""),
        excludePartnerIds: nextRejected
      });
      if (nextBest) {
        mergedOrder.partnerId = nextBest.id;
        mergedOrder.partnerName = nextBest.name;
        if (nextBest.plateNumber) mergedOrder.plateNumber = nextBest.plateNumber;
        reassignedFlag = true;
      } else {
        mergedOrder.partnerId = "";
        mergedOrder.partnerName = "Searching nearby Partner...";
        reassignedFlag = false;
      }
    }
    if (action !== "partner_decline") {
      let prevParsed = {};
      if (existingRow?.recordJson) {
        try {
          prevParsed = JSON.parse(existingRow.recordJson);
        } catch {
          prevParsed = {};
        }
      }
      const svcKey = normalizeServiceKeyServer(String(mergedOrder.rawServiceId || mergedOrder.serviceId || ""));
      const prevStatus = existingRow ? String(prevParsed.bookingStatus || "pending") : "pending";
      const nextStatus = String(mergedOrder.bookingStatus || "pending");
      const prevFlowIdx = existingRow ? Number(prevParsed.flowStageIndex || 0) : 0;
      const nextFlowIdx = Number(mergedOrder.flowStageIndex || 0);
      const isRatingOnlyPatch = typeof order?.customerRating === "number" && (prevStatus === "completed" || nextStatus === "completed");
      if (existingRow && (prevStatus === "completed" || prevStatus === "cancelled") && !isRatingOnlyPatch && nextStatus !== prevStatus) {
        mergedOrder.bookingStatus = prevStatus;
        mergedOrder.flowStageIndex = prevFlowIdx;
        if (prevParsed.flowStageLabel) {
          mergedOrder.flowStageLabel = prevParsed.flowStageLabel;
        }
      } else if (existingRow && nextStatus !== "cancelled" && prevStatus !== "cancelled" && nextFlowIdx < prevFlowIdx) {
        mergedOrder.flowStageIndex = prevFlowIdx;
        if (prevParsed.flowStageLabel) {
          mergedOrder.flowStageLabel = prevParsed.flowStageLabel;
        }
        mergedOrder.bookingStatus = prevStatus;
      }
      const isTransitionToActive = (svcKey === "taxi" || svcKey === "drive") && (prevStatus === "pending" || prevFlowIdx === 0) && (nextStatus === "accepted" || nextStatus === "in_progress");
      if (isTransitionToActive) {
        const claimingPid = String(mergedOrder.partnerId || actionPartnerId || "").trim();
        const activeLock = hasPartnerActiveRideOrderServer(claimingPid, id);
        if (activeLock.hasActive) {
          res.status(409).json({
            ok: false,
            code: "ACTIVE_ORDER_IN_PROGRESS",
            activeOrderId: activeLock.activeOrderId,
            error: `${SINGLE_ACTIVE_ORDER_LOCK_ERROR_SERVER} (Active #${activeLock.activeOrderId})`
          });
          return;
        }
      }
    }
    db.prepare(`
      INSERT INTO service_orders (
        id, serviceId, rawServiceId, partnerId, partnerName, customerName,
        countryCode, bookingStatus, flowStageIndex, recordJson, metaJson, createdAtIso, updatedAtIso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        serviceId = excluded.serviceId,
        rawServiceId = excluded.rawServiceId,
        partnerId = excluded.partnerId,
        partnerName = excluded.partnerName,
        customerName = excluded.customerName,
        countryCode = excluded.countryCode,
        bookingStatus = excluded.bookingStatus,
        flowStageIndex = excluded.flowStageIndex,
        recordJson = excluded.recordJson,
        metaJson = COALESCE(excluded.metaJson, service_orders.metaJson),
        updatedAtIso = excluded.updatedAtIso
    `).run(
      id,
      String(mergedOrder.serviceId || "eats"),
      String(mergedOrder.rawServiceId || mergedOrder.serviceId || "eats"),
      mergedOrder.partnerId ? String(mergedOrder.partnerId) : null,
      mergedOrder.partnerName ? String(mergedOrder.partnerName) : null,
      String(mergedOrder.customerName || "Customer"),
      String(mergedOrder.countryCode || "AE").toUpperCase(),
      String(mergedOrder.bookingStatus || "pending"),
      Number(mergedOrder.flowStageIndex || 0),
      JSON.stringify(mergedOrder),
      mergedMeta ? JSON.stringify(mergedMeta) : null,
      createdAtIso,
      nowIso
    );
    if (typeof mergedOrder.customerRating === "number" && mergedOrder.customerRating >= 1 && mergedOrder.customerRating <= 5) {
      const driveRow = db.prepare("SELECT id, driverId FROM orders WHERE id = ?").get(id);
      if (driveRow) {
        const cleanRating = Math.round(Number(mergedOrder.customerRating));
        const cleanReview = typeof mergedOrder.customerReview === "string" ? mergedOrder.customerReview.trim().slice(0, 500) : null;
        const cleanRatedAt = typeof mergedOrder.ratedAtIso === "string" && mergedOrder.ratedAtIso.trim() ? mergedOrder.ratedAtIso.trim().slice(0, 48) : nowIso;
        db.prepare(
          "UPDATE orders SET rating = ?, reviewText = COALESCE(?, reviewText), ratedAtIso = COALESCE(?, ratedAtIso) WHERE id = ?"
        ).run(cleanRating, cleanReview, cleanRatedAt, id);
        if (driveRow.driverId) {
          const stats = db.prepare("SELECT AVG(rating) as avgRating, COUNT(*) as cnt FROM orders WHERE driverId = ? AND rating > 0").get(String(driveRow.driverId));
          if (stats && typeof stats.avgRating === "number" && Number(stats.cnt || 0) > 0) {
            db.prepare("UPDATE users SET rating = ? WHERE id = ?").run(
              Number(stats.avgRating.toFixed(2)),
              String(driveRow.driverId)
            );
          }
        }
        const updatedDrive = db.prepare("SELECT * FROM orders WHERE id = ?").get(id);
        if (updatedDrive) {
          broadcastServerEvent("order:updated", { order: serializeOrderRow(updatedDrive) });
        }
      }
    }
    const mergedSvcId = String(mergedOrder.serviceId || "").toLowerCase();
    const mergedPartnerProgressed = Number(mergedOrder.flowStageIndex || 0) >= 1 || mergedOrder.bookingStatus === "accepted" || mergedOrder.bookingStatus === "in_progress";
    if (action !== "partner_decline" && (mergedSvcId === "eats" || mergedSvcId === "mart" || mergedSvcId === "marketplace") && mergedOrder.fulfillmentType !== "pickup" && mergedOrder.bookingStatus !== "completed" && mergedOrder.bookingStatus !== "cancelled" && mergedPartnerProgressed && !mergedOrder.assignedRiderId) {
      try {
        ensureDeliveryDispatchFromServiceOrderServer(mergedOrder);
      } catch {
      }
    }
    broadcastServerEvent("service-order:updated", { order: mergedOrder, meta: mergedMeta });
    if (reassignedFlag && mergedOrder.partnerId && String(mergedOrder.bookingStatus || "pending").toLowerCase() === "pending") {
      void dispatchHighPriorityOrderPushToPartners(mergedOrder);
      void dispatchOrderWhatsAppToMatchingPartners(mergedOrder);
    }
    try {
      upsertOrderGroupChatRoomServer({
        orderId: id,
        serviceId: String(mergedOrder.serviceId || "eats"),
        customerName: String(mergedOrder.customerName || "Customer"),
        customerPhone: mergedOrder.customerPhone ? String(mergedOrder.customerPhone) : void 0,
        customerPhoto: mergedOrder.customerPhoto ? String(mergedOrder.customerPhoto) : void 0,
        partnerId: mergedOrder.partnerId ? String(mergedOrder.partnerId) : void 0,
        partnerName: mergedOrder.partnerName ? String(mergedOrder.partnerName) : void 0,
        riderId: mergedOrder.assignedRiderId ? String(mergedOrder.assignedRiderId) : void 0,
        riderName: mergedOrder.assignedRiderName ? String(mergedOrder.assignedRiderName) : void 0,
        riderMobile: mergedOrder.assignedRiderMobile ? String(mergedOrder.assignedRiderMobile) : void 0,
        orderSummary: String(mergedOrder.summary || "Order"),
        orderStatus: String(mergedOrder.flowStageLabel || mergedOrder.bookingStatus || "Order Placed"),
        countryCode: String(mergedOrder.countryCode || "AE").toUpperCase(),
        createdAtIso
      });
    } catch {
    }
    res.json({
      ok: true,
      ...reassignedFlag !== void 0 ? { reassigned: reassignedFlag } : {},
      order: mergedOrder,
      meta: mergedMeta
    });
  });
  app.get("/api/partner-withdrawals", (_req, res) => {
    try {
      const rows = db.prepare("SELECT recordJson, rawServiceId, createdAtIso, updatedAtIso FROM partner_withdrawals ORDER BY createdAtIso DESC").all();
      const withdrawals = rows.map((r) => {
        try {
          const parsed = JSON.parse(r.recordJson);
          return {
            ...parsed,
            rawServiceId: parsed.rawServiceId ?? r.rawServiceId ?? void 0,
            createdAtIso: parsed.createdAtIso ?? r.createdAtIso,
            updatedAtIso: parsed.updatedAtIso ?? r.updatedAtIso
          };
        } catch {
          return null;
        }
      }).filter(Boolean);
      res.json({ ok: true, withdrawals });
    } catch {
      res.status(500).json({ error: "Could not load partner withdrawals" });
    }
  });
  app.post("/api/partner-withdrawals", (req, res) => {
    const body = req.body || {};
    const raw = body.withdrawal && typeof body.withdrawal === "object" ? body.withdrawal : body;
    const id = String(raw.id || "").trim();
    if (!id) {
      res.status(400).json({ error: "Withdrawal id is required" });
      return;
    }
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const createdAtIso = typeof raw.createdAtIso === "string" && raw.createdAtIso ? raw.createdAtIso : nowIso;
    const serviceId = String(raw.serviceId || "eats");
    const rawServiceId = raw.rawServiceId ? String(raw.rawServiceId) : serviceId;
    const partnerId = raw.partnerId ? String(raw.partnerId) : null;
    const partnerName = String(raw.partnerName || "Partner");
    const countryCode = String(raw.countryCode || "AE").toUpperCase();
    const amount = Number(raw.amount || 0);
    const status = String(raw.status || "Pending");
    const storedRecord = {
      ...raw,
      id,
      serviceId,
      rawServiceId,
      partnerId: partnerId || "",
      partnerName,
      countryCode,
      amount,
      status,
      createdAtIso,
      updatedAtIso: nowIso
    };
    db.prepare(`
      INSERT INTO partner_withdrawals (
        id, serviceId, rawServiceId, partnerId, partnerName, countryCode, amount, status, recordJson, createdAtIso, updatedAtIso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        serviceId = excluded.serviceId,
        rawServiceId = excluded.rawServiceId,
        partnerId = excluded.partnerId,
        partnerName = excluded.partnerName,
        countryCode = excluded.countryCode,
        amount = excluded.amount,
        status = excluded.status,
        recordJson = excluded.recordJson,
        updatedAtIso = excluded.updatedAtIso
    `).run(
      id,
      serviceId,
      rawServiceId,
      partnerId,
      partnerName,
      countryCode,
      amount,
      status,
      JSON.stringify(storedRecord),
      createdAtIso,
      nowIso
    );
    broadcastServerEvent("partner-withdrawal:created", { withdrawal: storedRecord });
    res.json({ ok: true, withdrawal: storedRecord });
  });
  app.patch("/api/partner-withdrawals/:id", (req, res) => {
    const id = String(req.params.id || "").trim();
    if (!id) {
      res.status(400).json({ error: "Withdrawal id is required" });
      return;
    }
    const body = req.body || {};
    const patch = body.withdrawal && typeof body.withdrawal === "object" ? body.withdrawal : body;
    const existingRow = db.prepare("SELECT recordJson, createdAtIso FROM partner_withdrawals WHERE id = ?").get(id);
    let existingRecord = {};
    if (existingRow?.recordJson) {
      try {
        existingRecord = JSON.parse(existingRow.recordJson);
      } catch {
        existingRecord = {};
      }
    }
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const createdAtIso = typeof existingRecord.createdAtIso === "string" && existingRecord.createdAtIso || existingRow?.createdAtIso || typeof patch.createdAtIso === "string" && patch.createdAtIso || nowIso;
    const merged = {
      ...existingRecord,
      ...patch,
      id,
      createdAtIso,
      updatedAtIso: nowIso
    };
    const serviceId = String(merged.serviceId || "eats");
    const rawServiceId = merged.rawServiceId ? String(merged.rawServiceId) : serviceId;
    const partnerId = merged.partnerId ? String(merged.partnerId) : null;
    const partnerName = String(merged.partnerName || "Partner");
    const countryCode = String(merged.countryCode || "AE").toUpperCase();
    const amount = Number(merged.amount || 0);
    const status = String(merged.status || "Pending");
    db.prepare(`
      INSERT INTO partner_withdrawals (
        id, serviceId, rawServiceId, partnerId, partnerName, countryCode, amount, status, recordJson, createdAtIso, updatedAtIso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        serviceId = excluded.serviceId,
        rawServiceId = excluded.rawServiceId,
        partnerId = excluded.partnerId,
        partnerName = excluded.partnerName,
        countryCode = excluded.countryCode,
        amount = excluded.amount,
        status = excluded.status,
        recordJson = excluded.recordJson,
        updatedAtIso = excluded.updatedAtIso
    `).run(
      id,
      serviceId,
      rawServiceId,
      partnerId,
      partnerName,
      countryCode,
      amount,
      status,
      JSON.stringify(merged),
      createdAtIso,
      nowIso
    );
    broadcastServerEvent("partner-withdrawal:updated", { withdrawal: merged });
    res.json({ ok: true, withdrawal: merged });
  });
  app.get("/api/partner-portal/state", (_req, res) => {
    try {
      const itemRows = db.prepare("SELECT id, serviceId, recordJson, updatedAtIso FROM partner_portal_items ORDER BY updatedAtIso DESC").all();
      const items = itemRows.map((r) => {
        try {
          return JSON.parse(r.recordJson);
        } catch {
          return null;
        }
      }).filter((x) => Boolean(x));
      const spaSlots = db.prepare("SELECT id, date, time, status, customerName, updatedAtIso FROM partner_portal_spa_slots ORDER BY updatedAtIso DESC").all();
      const kvRows = db.prepare("SELECT key, valueJson FROM partner_portal_kv").all();
      const kv = {};
      for (const row of kvRows) {
        try {
          kv[row.key] = JSON.parse(row.valueJson);
        } catch {
        }
      }
      res.json({ ok: true, items, spaSlots, kv });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
  app.post("/api/partner-portal/items", (req, res) => {
    const body = req.body || {};
    const raw = body.item && typeof body.item === "object" ? body.item : body;
    const id = String(raw.id || "").trim();
    const serviceId = String(raw.serviceId || "").trim();
    if (!id || !serviceId) {
      res.status(400).json({ error: "Item id and serviceId are required." });
      return;
    }
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const record = { ...raw, id, serviceId, updatedAtIso: nowIso };
    db.prepare(`
      INSERT INTO partner_portal_items (id, serviceId, recordJson, updatedAtIso)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        serviceId = excluded.serviceId,
        recordJson = excluded.recordJson,
        updatedAtIso = excluded.updatedAtIso
    `).run(id, serviceId, JSON.stringify(record), nowIso);
    broadcastServerEvent("partner-portal:updated", { type: "item-upserted", id, serviceId, item: record });
    res.json({ ok: true, item: record });
  });
  app.patch("/api/partner-portal/items/:id", (req, res) => {
    const id = String(req.params.id || "").trim();
    if (!id) {
      res.status(400).json({ error: "Item id is required." });
      return;
    }
    const body = req.body || {};
    const patch = body.patch && typeof body.patch === "object" ? body.patch : body;
    const existing = db.prepare("SELECT serviceId, recordJson FROM partner_portal_items WHERE id = ?").get(id);
    let base = {};
    if (existing?.recordJson) {
      try {
        base = JSON.parse(existing.recordJson);
      } catch {
        base = {};
      }
    }
    const serviceId = String(patch.serviceId || base.serviceId || existing?.serviceId || body.serviceId || "mart");
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const merged = { ...base, ...patch, id, serviceId, updatedAtIso: nowIso };
    db.prepare(`
      INSERT INTO partner_portal_items (id, serviceId, recordJson, updatedAtIso)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        serviceId = excluded.serviceId,
        recordJson = excluded.recordJson,
        updatedAtIso = excluded.updatedAtIso
    `).run(id, serviceId, JSON.stringify(merged), nowIso);
    broadcastServerEvent("partner-portal:updated", { type: "item-updated", id, serviceId, item: merged });
    res.json({ ok: true, item: merged });
  });
  app.delete("/api/partner-portal/items/:id", (req, res) => {
    const id = String(req.params.id || "").trim();
    if (!id) {
      res.status(400).json({ error: "Item id is required." });
      return;
    }
    db.prepare("DELETE FROM partner_portal_items WHERE id = ?").run(id);
    const kvRow = db.prepare("SELECT valueJson FROM partner_portal_kv WHERE key = ?").get("deleted_item_ids");
    let deletedIds = [];
    if (kvRow?.valueJson) {
      try {
        const parsed = JSON.parse(kvRow.valueJson);
        if (Array.isArray(parsed)) deletedIds = parsed.map((x) => String(x));
      } catch {
        deletedIds = [];
      }
    }
    if (!deletedIds.includes(id)) {
      deletedIds.push(id);
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      db.prepare(`
        INSERT INTO partner_portal_kv (key, valueJson, updatedAtIso)
        VALUES (?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET
          valueJson = excluded.valueJson,
          updatedAtIso = excluded.updatedAtIso
      `).run("deleted_item_ids", JSON.stringify(deletedIds), nowIso);
    }
    broadcastServerEvent("partner-portal:updated", { type: "item-deleted", id });
    res.json({ ok: true, id });
  });
  app.post("/api/partner-portal/spa-slots", (req, res) => {
    const body = req.body || {};
    const raw = body.slot && typeof body.slot === "object" ? body.slot : body;
    const id = String(raw.id || "").trim();
    const date = String(raw.date || "").trim();
    const time = String(raw.time || "").trim();
    if (!id || !date || !time) {
      res.status(400).json({ error: "Slot id, date, and time are required." });
      return;
    }
    const status = raw.status === "booked" ? "booked" : "available";
    const customerName = raw.customerName ? String(raw.customerName) : null;
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    db.prepare(`
      INSERT INTO partner_portal_spa_slots (id, date, time, status, customerName, updatedAtIso)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        date = excluded.date,
        time = excluded.time,
        status = excluded.status,
        customerName = excluded.customerName,
        updatedAtIso = excluded.updatedAtIso
    `).run(id, date, time, status, customerName, nowIso);
    const saved = { id, date, time, status, ...customerName ? { customerName } : {} };
    broadcastServerEvent("partner-portal:updated", { type: "spa-slot-upserted", slot: saved });
    res.json({ ok: true, slot: saved });
  });
  app.post("/api/partner-portal/kv", (req, res) => {
    const body = req.body || {};
    const key = String(body.key || "").trim();
    if (!key) {
      res.status(400).json({ error: "Key is required." });
      return;
    }
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    db.prepare(`
      INSERT INTO partner_portal_kv (key, valueJson, updatedAtIso)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET
        valueJson = excluded.valueJson,
        updatedAtIso = excluded.updatedAtIso
    `).run(key, JSON.stringify(body.value ?? {}), nowIso);
    broadcastServerEvent("partner-portal:updated", { type: "kv-updated", key });
    res.json({ ok: true, key });
  });
  app.get("/api/partners/registrations", (req, res) => {
    try {
      const isSummary = String(req.query?.summary || "") === "1";
      const stripHeavyMedia = (val) => {
        if (!isSummary || val === null || val === void 0) return val;
        if (typeof val === "string") {
          if (val.startsWith("data:") && val.length > 8192) {
            return void 0;
          }
          return val;
        }
        if (Array.isArray(val)) {
          return val.map((item) => stripHeavyMedia(item));
        }
        if (typeof val === "object") {
          const out = {};
          for (const [k, v] of Object.entries(val)) {
            const cleaned = stripHeavyMedia(v);
            if (cleaned !== void 0) {
              out[k] = cleaned;
            }
          }
          return out;
        }
        return val;
      };
      const regRows = db.prepare("SELECT * FROM partner_registrations ORDER BY createdAtIso DESC").all();
      const seenIds = /* @__PURE__ */ new Set();
      const items = [];
      for (const row of regRows) {
        seenIds.add(row.id);
        let parsed = {};
        try {
          parsed = stripHeavyMedia(JSON.parse(row.recordJson)) || {};
        } catch {
          parsed = {};
        }
        const safeRowPhoto = isSummary && row.photoUrl && row.photoUrl.startsWith("data:") && row.photoUrl.length > 8192 ? "" : row.photoUrl;
        items.push({
          ...parsed,
          id: row.id,
          serviceId: row.serviceId,
          originalServiceId: row.originalServiceId || parsed.originalServiceId || row.serviceId,
          name: row.name,
          mobile: parsed.mobile || row.phone,
          phone: row.phone,
          email: row.email || parsed.email || "",
          countryCode: row.countryCode,
          city: row.city || "",
          area: row.area || "",
          photoUrl: safeRowPhoto || parsed.photoUrl || "",
          approvalStatus: row.approvalStatus,
          autoVerified: Boolean(row.autoVerified ?? parsed.autoVerified),
          autoVerifyCheckedAt: row.autoVerifyCheckedAt || parsed.autoVerifyCheckedAt,
          rejectReason: row.rejectReason || void 0,
          moreDocsRequestNote: row.moreDocsRequestNote || void 0,
          createdAt: parsed.createdAt || row.createdAtIso,
          updatedAt: row.updatedAtIso
        });
      }
      const driverUsers = db.prepare("SELECT * FROM users WHERE role = 'driver' AND id NOT IN ('drv1','drv2','drv3','drv4') ORDER BY createdAt DESC").all();
      for (const drv of driverUsers) {
        const id = String(drv.id || "");
        if (!id || seenIds.has(id)) continue;
        seenIds.add(id);
        const drvPhoto = String(drv.photo || "");
        const safeDrvPhoto = isSummary && drvPhoto.startsWith("data:") && drvPhoto.length > 8192 ? "" : drvPhoto;
        items.push({
          id,
          serviceId: "drive",
          originalServiceId: "drive",
          name: String(drv.name || "Driver"),
          mobile: String(drv.phone || ""),
          phone: String(drv.phone || ""),
          email: String(drv.email || ""),
          countryCode: String(drv.countryCode || "AE").toUpperCase(),
          city: String(drv.city || ""),
          area: "",
          photoUrl: safeDrvPhoto,
          approvalStatus: String(drv.approvalStatus || "approved").toLowerCase() === "pending" ? "approved" : String(drv.approvalStatus || "approved"),
          autoVerified: Boolean(drv.autoVerified),
          autoVerifyCheckedAt: drv.autoVerifyCheckedAt ? String(drv.autoVerifyCheckedAt) : void 0,
          rejectReason: drv.rejectionReason ? String(drv.rejectionReason) : void 0,
          approvedAt: drv.approvedAt ? String(drv.approvedAt) : void 0,
          featuredUntil: drv.featuredUntil ? String(drv.featuredUntil) : void 0,
          createdAt: String(drv.createdAt || (/* @__PURE__ */ new Date()).toISOString())
        });
      }
      const deliveryRiderRows = db.prepare("SELECT id, recordJson, updatedAtIso FROM delivery_riders ORDER BY updatedAtIso DESC").all();
      for (const dr of deliveryRiderRows) {
        const id = String(dr.id || "");
        if (!id || seenIds.has(id)) continue;
        try {
          const parsed = JSON.parse(dr.recordJson);
          seenIds.add(id);
          items.push({
            ...parsed,
            id,
            serviceId: "delivery",
            originalServiceId: "delivery",
            name: String(parsed.name || "Delivery Rider"),
            mobile: String(parsed.mobile || parsed.phone || ""),
            phone: String(parsed.mobile || parsed.phone || ""),
            email: String(parsed.email || ""),
            countryCode: normalizeCountryIso(String(parsed.countryCode || "AE")),
            city: String(parsed.city || "Dubai"),
            area: String(parsed.area || ""),
            photoUrl: String(parsed.photoUrl || ""),
            approvalStatus: String(parsed.approvalStatus || "approved").toLowerCase() === "pending" ? "approved" : String(parsed.approvalStatus || "approved"),
            createdAt: String(parsed.createdAtIso || dr.updatedAtIso || (/* @__PURE__ */ new Date()).toISOString())
          });
        } catch {
        }
      }
      res.json({ ok: true, items });
    } catch {
      res.status(500).json({ error: "Could not load partner registrations." });
    }
  });
  app.get("/api/customers", (_req, res) => {
    try {
      const rows = db.prepare("SELECT * FROM users WHERE role = 'customer' ORDER BY createdAt DESC").all();
      const driveOrders = db.prepare("SELECT customerId, status, totalAmount FROM orders").all();
      const svcOrderRows = db.prepare("SELECT customerName, bookingStatus, recordJson FROM service_orders").all();
      const statsByCustomerId = /* @__PURE__ */ new Map();
      for (const ord of driveOrders) {
        const cid = String(ord.customerId || "").trim();
        if (!cid) continue;
        const entry = statsByCustomerId.get(cid) || { ordersCount: 0, totalSpent: 0, cancelCount: 0 };
        entry.ordersCount += 1;
        if (String(ord.status || "").toLowerCase() === "cancelled") {
          entry.cancelCount += 1;
        } else {
          entry.totalSpent += Number(ord.totalAmount || 0);
        }
        statsByCustomerId.set(cid, entry);
      }
      const parsedSvcOrders = svcOrderRows.map((row) => {
        let rec = {};
        if (row.recordJson) {
          try {
            rec = JSON.parse(String(row.recordJson));
          } catch {
            rec = {};
          }
        }
        return {
          customerId: String(rec.customerId || "").trim(),
          customerName: String(rec.customerName || row.customerName || "").trim().toLowerCase(),
          phoneDigits: String(rec.customerPhone || "").replace(/\D/g, ""),
          amount: Number(rec.amount || 0),
          isCancelled: String(rec.bookingStatus || row.bookingStatus || "").toLowerCase() === "cancelled"
        };
      });
      const items = rows.map((u) => {
        const uid = String(u.id || "");
        const uNameLower = String(u.name || "").trim().toLowerCase();
        const uPhoneDigits = String(u.phone || "").replace(/\D/g, "");
        const custIso = normalizeCountryIso(String(u.countryCode || "AE"));
        let custDocs = {};
        if (u.customerDocsJson) {
          try {
            custDocs = JSON.parse(String(u.customerDocsJson));
          } catch {
            custDocs = {};
          }
        }
        const driveStats = statsByCustomerId.get(uid) || { ordersCount: 0, totalSpent: 0, cancelCount: 0 };
        let svcCount = 0;
        let svcSpent = 0;
        let svcCancels = 0;
        for (const sOrd of parsedSvcOrders) {
          const matchesId = Boolean(sOrd.customerId && sOrd.customerId === uid);
          const matchesPhone = Boolean(
            uPhoneDigits.length >= 6 && sOrd.phoneDigits.length >= 6 && (sOrd.phoneDigits.endsWith(uPhoneDigits.slice(-7)) || uPhoneDigits.endsWith(sOrd.phoneDigits.slice(-7)))
          );
          const matchesName = Boolean(
            uNameLower.length >= 3 && sOrd.customerName === uNameLower && !sOrd.customerId && !sOrd.phoneDigits
          );
          if (matchesId || matchesPhone || matchesName) {
            svcCount += 1;
            if (sOrd.isCancelled) svcCancels += 1;
            else svcSpent += Number.isFinite(sOrd.amount) ? sOrd.amount : 0;
          }
        }
        return {
          id: uid,
          name: String(u.name || "Customer"),
          mobile: String(u.phone || ""),
          phone: String(u.phone || ""),
          email: u.email ? String(u.email) : "",
          photoUrl: u.photo ? String(u.photo) : "",
          countryCode: custIso,
          customerCountry: getCountryDisplayName(custIso),
          customerCountryCode: getCountryDialCode(custIso),
          city: u.city ? String(u.city) : "",
          language: u.language ? String(u.language) : "en",
          walletBalance: Number(u.walletBalance || 0),
          bonusBalance: Number(u.bonusBalance || 0),
          rating: Number(u.rating || 5),
          referralCode: u.referralCode ? String(u.referralCode) : void 0,
          ordersCount: driveStats.ordersCount + svcCount,
          totalSpent: Number((driveStats.totalSpent + svcSpent).toFixed(2)),
          cancelCount: driveStats.cancelCount + svcCancels,
          approvalStatus: String(u.approvalStatus || "approved").toLowerCase() === "pending" ? "approved" : String(u.approvalStatus || "approved"),
          autoVerified: Boolean(u.autoVerified),
          autoVerifyCheckedAt: u.autoVerifyCheckedAt ? String(u.autoVerifyCheckedAt) : void 0,
          ...custDocs,
          rejectReason: u.rejectionReason ? String(u.rejectionReason) : void 0,
          approvedAt: u.approvedAt ? String(u.approvedAt) : void 0,
          createdAt: String(u.createdAt || (/* @__PURE__ */ new Date()).toISOString())
        };
      });
      res.json({ ok: true, items });
    } catch {
      res.status(500).json({ error: "Could not load customers." });
    }
  });
  app.post("/api/customers/sync", (req, res) => {
    try {
      const body = req.body || {};
      const id = String(body.id || "").trim();
      const name = String(body.name || "").trim();
      if (!id || !name) {
        res.status(400).json({ error: "Customer id and name are required." });
        return;
      }
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      const ccLower = String(body.countryCode || "ae").toLowerCase();
      const phoneStr = String(body.phone || body.mobile || "").trim();
      const emailStr = String(body.email || "").trim();
      const photoStr = String(body.photoUrl || "").trim();
      const cityStr = String(body.city || "").trim();
      const langStr = String(body.language || "").trim();
      const allowed = /* @__PURE__ */ new Set(["pending", "approved", "rejected", "blocked"]);
      const rawReqStatus = String(body.approvalStatus || "").toLowerCase();
      const requestedStatus = allowed.has(rawReqStatus) ? rawReqStatus === "pending" ? "approved" : rawReqStatus : "approved";
      const existing = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
      const existingStatus = String(existing?.approvalStatus || "").toLowerCase();
      const effectiveStatus = existingStatus === "blocked" || existingStatus === "rejected" ? existingStatus : requestedStatus;
      const isOnlineInt = effectiveStatus === "approved" ? 1 : 0;
      const lockedCcLower = existing?.countryCode && String(existing.countryCode).trim() ? String(existing.countryCode).trim().toLowerCase() : ccLower;
      let prevCustDocs = {};
      if (existing?.customerDocsJson) {
        try {
          prevCustDocs = JSON.parse(String(existing.customerDocsJson));
        } catch {
          prevCustDocs = {};
        }
      }
      const bodyObj = body;
      const hasDocUpdates = Boolean(
        bodyObj.idNumber || bodyObj.idExpiryDate || bodyObj.profilePhoto || bodyObj.idFrontPhoto || bodyObj.idBackPhoto || bodyObj.passportPhoto || bodyObj.drivingLicenseOrVisaPhoto || bodyObj.selfiePhoto || bodyObj.documents || bodyObj.otpVerified !== void 0 || bodyObj.source || bodyObj.autoVerified !== void 0
      );
      const nextCustDocs = {
        ...prevCustDocs,
        ...bodyObj.idNumber ? { idNumber: String(bodyObj.idNumber).trim() } : {},
        ...bodyObj.idExpiryDate ? { idExpiryDate: String(bodyObj.idExpiryDate).trim() } : {},
        ...bodyObj.profilePhoto ? { profilePhoto: bodyObj.profilePhoto } : {},
        ...bodyObj.idFrontPhoto ? { idFrontPhoto: bodyObj.idFrontPhoto } : {},
        ...bodyObj.idBackPhoto ? { idBackPhoto: bodyObj.idBackPhoto } : {},
        ...bodyObj.passportPhoto ? { passportPhoto: bodyObj.passportPhoto } : {},
        ...bodyObj.drivingLicenseOrVisaPhoto ? { drivingLicenseOrVisaPhoto: bodyObj.drivingLicenseOrVisaPhoto } : {},
        ...bodyObj.selfiePhoto ? { selfiePhoto: bodyObj.selfiePhoto } : {},
        ...bodyObj.documents && typeof bodyObj.documents === "object" ? { documents: bodyObj.documents } : {},
        ...bodyObj.otpVerified !== void 0 ? { otpVerified: Boolean(bodyObj.otpVerified) } : {},
        ...bodyObj.source ? { source: String(bodyObj.source).trim() } : {}
      };
      const nextCustDocsJson = Object.keys(nextCustDocs).length > 0 ? JSON.stringify(nextCustDocs) : null;
      const nextAutoVerifiedInt = bodyObj.autoVerified !== void 0 ? bodyObj.autoVerified ? 1 : 0 : existing?.autoVerified !== void 0 ? existing.autoVerified ? 1 : 0 : effectiveStatus === "approved" ? 1 : 0;
      if (existing) {
        db.prepare(`
          UPDATE users SET
            name = ?,
            phone = COALESCE(NULLIF(?, ''), phone),
            email = COALESCE(NULLIF(?, ''), email),
            photo = COALESCE(NULLIF(?, ''), photo),
            city = COALESCE(NULLIF(?, ''), city),
            language = COALESCE(NULLIF(?, ''), language),
            countryCode = ?,
            approvalStatus = ?,
            autoVerified = ?,
            isOnline = ?,
            customerDocsJson = COALESCE(?, customerDocsJson)
          WHERE id = ?
        `).run(
          name,
          phoneStr,
          emailStr,
          photoStr,
          cityStr,
          langStr,
          lockedCcLower,
          effectiveStatus,
          nextAutoVerifiedInt,
          isOnlineInt,
          hasDocUpdates ? nextCustDocsJson : null,
          id
        );
      } else {
        const coords = resolveCityCoordinates(cityStr, ccLower);
        const myReferralCode = generateReferralCodeForUser(id, name);
        db.prepare(`
          INSERT INTO users (
            id, role, name, phone, email, photo, countryCode, city, language,
            approvalStatus, autoVerified, autoVerifyCheckedAt, isOnline, currentLat, currentLng, walletBalance, bonusBalance,
            rating, referralCode, createdAt, approvedAt, customerDocsJson
          ) VALUES (?, 'customer', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 5.0, ?, ?, ?, ?)
        `).run(
          id,
          name,
          phoneStr,
          emailStr || "",
          photoStr || IMAGES.customerAvatar,
          ccLower,
          cityStr,
          langStr || "en",
          effectiveStatus,
          nextAutoVerifiedInt,
          effectiveStatus === "approved" ? nowIso : null,
          isOnlineInt,
          coords.lat,
          coords.lng,
          myReferralCode,
          String(body.createdAt || nowIso),
          effectiveStatus === "approved" ? nowIso : null,
          nextCustDocsJson
        );
      }
      const row = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
      let rowDocs = {};
      if (row.customerDocsJson) {
        try {
          rowDocs = JSON.parse(String(row.customerDocsJson));
        } catch {
          rowDocs = {};
        }
      }
      const custIso = normalizeCountryIso(String(row.countryCode || ccLower));
      const customerPayload = {
        id: String(row.id || id),
        name: String(row.name || name),
        mobile: String(row.phone || phoneStr),
        phone: String(row.phone || phoneStr),
        email: row.email ? String(row.email) : emailStr,
        photoUrl: row.photo ? String(row.photo) : photoStr,
        countryCode: custIso,
        customerCountry: getCountryDisplayName(custIso),
        customerCountryCode: getCountryDialCode(custIso),
        city: row.city ? String(row.city) : cityStr,
        language: row.language ? String(row.language) : langStr || "en",
        walletBalance: Number(row.walletBalance || 0),
        bonusBalance: Number(row.bonusBalance || 0),
        referralCode: row.referralCode ? String(row.referralCode) : void 0,
        approvalStatus: String(row.approvalStatus || effectiveStatus),
        autoVerified: Boolean(row.autoVerified),
        autoVerifyCheckedAt: row.autoVerifyCheckedAt ? String(row.autoVerifyCheckedAt) : void 0,
        ...rowDocs,
        rejectReason: row.rejectionReason ? String(row.rejectionReason) : void 0,
        approvedAt: row.approvedAt ? String(row.approvedAt) : void 0,
        createdAt: String(row.createdAt || nowIso)
      };
      broadcastServerEvent(existing ? "customer:approval-updated" : "customer:registered", {
        customer: customerPayload
      });
      res.json({ ok: true, customer: customerPayload });
    } catch {
      res.status(500).json({ error: "Could not sync customer account." });
    }
  });
  app.post("/api/partners/sync", (req, res) => {
    const body = req.body;
    if (!body.id || !body.name) {
      res.status(400).json({ error: "Partner id and name are required." });
      return;
    }
    const id = String(body.id).trim();
    const serviceId = normalizePartnerServiceKey(body.serviceId || "drive") || "drive";
    if (serviceId === "marketplace") {
      res.status(400).json({ error: "Marketplace is customer-only and does not use Partner accounts." });
      return;
    }
    const originalServiceId = normalizePartnerServiceKey(body.originalServiceId || serviceId) || serviceId;
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const rp = body.registrationProfile || {};
    const ccUpper = String(body.countryCode || rp.countryCode || "AE").toUpperCase();
    const ccLower = ccUpper.toLowerCase();
    const phoneStr = String(body.phone || body.mobile || "");
    const whatsappStr = String(body.whatsappNumber || rp.whatsappNumber || phoneStr || "");
    const emailStr = String(body.email || rp.email || "");
    const cityStr = String(body.city || rp.city || "");
    const areaStr = String(body.area || rp.area || "");
    const photoStr = String(body.photoUrl || "");
    const allowedStatuses = /* @__PURE__ */ new Set([
      "pending",
      "approved",
      "rejected",
      "cancelled",
      "more_docs_requested",
      "blocked",
      "suspended"
    ]);
    const rawReqStatus = String(body.approvalStatus || "").toLowerCase();
    const requestedStatus = allowedStatuses.has(rawReqStatus) ? rawReqStatus === "pending" || rawReqStatus === "more_docs_requested" ? "approved" : rawReqStatus : "approved";
    const existingReg = db.prepare("SELECT * FROM partner_registrations WHERE id = ?").get(id);
    const lockedCcUpper = existingReg?.countryCode && String(existingReg.countryCode).trim() ? normalizeCountryIso(String(existingReg.countryCode)) : normalizeCountryIso(ccUpper);
    const lockedCcLower = lockedCcUpper.toLowerCase();
    const existingRegStatus = String(existingReg?.approvalStatus || "").toLowerCase();
    const effectiveStatus = existingRegStatus === "blocked" || existingRegStatus === "suspended" || existingRegStatus === "rejected" || existingRegStatus === "cancelled" ? existingRegStatus : requestedStatus;
    const effectiveRejectReason = body.rejectReason ?? existingReg?.rejectReason ?? "";
    const effectiveMoreDocsNote = body.moreDocsRequestNote ?? existingReg?.moreDocsRequestNote ?? "";
    const createdAtIso = String(body.createdAt || existingReg?.createdAtIso || nowIso);
    let mergedRecord = {};
    if (existingReg?.recordJson) {
      try {
        mergedRecord = JSON.parse(existingReg.recordJson);
      } catch {
        mergedRecord = {};
      }
    }
    const regDriveVeh = rp.driveDetails?.vehicleType || "";
    const regDelVeh = rp.deliveryDetails?.vehicleType || "";
    const regDelPlate = rp.deliveryDetails?.plateNumber || "";
    const regTaxiVeh = rp.taxiDetails?.carModel || "";
    const vehDetVeh = body.vehicleDetails?.vehicleType || "";
    const existingTaxiRpVeh = mergedRecord.registrationProfile?.taxiDetails?.carModel || "";
    const bodyVehTrim = String(body.vehicleType || "").trim();
    const isGenericTaxiPlaceholder = bodyVehTrim.toLowerCase() === "taxi";
    const syncedVehicleTypeRaw = String(
      (serviceId === "delivery" ? regDelVeh : "") || (serviceId === "taxi" ? regTaxiVeh || (!isGenericTaxiPlaceholder ? bodyVehTrim : "") || vehDetVeh || existingTaxiRpVeh || String(mergedRecord.vehicleType || "") || bodyVehTrim : "") || bodyVehTrim || vehDetVeh || regDelVeh || regDriveVeh || regTaxiVeh || mergedRecord.vehicleType || ""
    ).trim();
    const canonicalSyncedVeh = serviceId === "delivery" ? syncedVehicleTypeRaw : normalizeCanonicalVehicleServer(syncedVehicleTypeRaw);
    const resolvedEffectiveOnline = effectiveStatus === "approved" && (typeof body.isOnline === "boolean" ? body.isOnline : typeof mergedRecord.isOnline === "boolean" ? Boolean(mergedRecord.isOnline) : true);
    const cityCoordsAll = resolveCityCoordinates(cityStr, lockedCcLower);
    const syncedLat = Number.isFinite(body.currentLat) ? Number(body.currentLat) : typeof mergedRecord.currentLat === "number" && Number.isFinite(mergedRecord.currentLat) ? mergedRecord.currentLat : cityCoordsAll.lat;
    const syncedLng = Number.isFinite(body.currentLng) ? Number(body.currentLng) : typeof mergedRecord.currentLng === "number" && Number.isFinite(mergedRecord.currentLng) ? mergedRecord.currentLng : cityCoordsAll.lng;
    const resolvedWhatsapp = whatsappStr || String(mergedRecord.whatsappNumber || "") || String(mergedRecord.registrationProfile?.whatsappNumber || "") || phoneStr || String(mergedRecord.phone || "");
    mergedRecord = {
      ...mergedRecord,
      id,
      serviceId,
      originalServiceId,
      name: String(body.name),
      mobile: phoneStr || String(mergedRecord.mobile || ""),
      phone: phoneStr || String(mergedRecord.phone || ""),
      whatsappNumber: resolvedWhatsapp,
      email: emailStr || String(mergedRecord.email || ""),
      countryCode: lockedCcUpper,
      partnerCountry: getCountryDisplayName(lockedCcUpper),
      partnerCountryCode: String(body.dialCode || mergedRecord.dialCode || getCountryDialCode(lockedCcUpper)),
      partnerCity: cityStr || String(mergedRecord.city || ""),
      dialCode: body.dialCode || mergedRecord.dialCode || getCountryDialCode(lockedCcUpper),
      currency: body.currency || mergedRecord.currency || getCountryCurrencyCode(lockedCcUpper),
      photoUrl: photoStr || String(mergedRecord.photoUrl || ""),
      photoFilePath: body.photoFilePath || mergedRecord.photoFilePath || photoStr,
      city: cityStr || String(mergedRecord.city || ""),
      area: areaStr || String(mergedRecord.area || ""),
      approvalStatus: effectiveStatus,
      isOnline: resolvedEffectiveOnline,
      currentLat: syncedLat,
      currentLng: syncedLng,
      lastSeenIso: nowIso,
      ...canonicalSyncedVeh || syncedVehicleTypeRaw ? { vehicleType: canonicalSyncedVeh || syncedVehicleTypeRaw } : {},
      ...body.vehicleLabel ? { vehicleLabel: String(body.vehicleLabel) } : {},
      ...body.plateNumber ? { plateNumber: String(body.plateNumber) } : {},
      ...effectiveRejectReason ? { rejectReason: effectiveRejectReason } : {},
      ...effectiveMoreDocsNote ? { moreDocsRequestNote: effectiveMoreDocsNote } : {},
      ...body.vehicleDetails ? { vehicleDetails: body.vehicleDetails } : {},
      ...body.registrationProfile ? { registrationProfile: body.registrationProfile } : {},
      createdAt: createdAtIso,
      updatedAt: nowIso
    };
    db.prepare(`
      INSERT INTO partner_registrations (
        id, serviceId, originalServiceId, name, phone, whatsappNumber, email, countryCode, city, area,
        photoUrl, approvalStatus, rejectReason, moreDocsRequestNote, recordJson, createdAtIso, updatedAtIso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        serviceId = excluded.serviceId,
        originalServiceId = excluded.originalServiceId,
        name = excluded.name,
        phone = COALESCE(NULLIF(excluded.phone, ''), partner_registrations.phone),
        whatsappNumber = COALESCE(NULLIF(excluded.whatsappNumber, ''), partner_registrations.whatsappNumber),
        email = COALESCE(NULLIF(excluded.email, ''), partner_registrations.email),
        countryCode = CASE WHEN COALESCE(partner_registrations.countryCode, '') = '' THEN excluded.countryCode ELSE partner_registrations.countryCode END,
        city = COALESCE(NULLIF(excluded.city, ''), partner_registrations.city),
        area = COALESCE(NULLIF(excluded.area, ''), partner_registrations.area),
        photoUrl = COALESCE(NULLIF(excluded.photoUrl, ''), partner_registrations.photoUrl),
        approvalStatus = ?,
        rejectReason = COALESCE(NULLIF(?, ''), partner_registrations.rejectReason),
        moreDocsRequestNote = COALESCE(NULLIF(?, ''), partner_registrations.moreDocsRequestNote),
        recordJson = excluded.recordJson,
        updatedAtIso = excluded.updatedAtIso
    `).run(
      id,
      serviceId,
      originalServiceId,
      String(body.name),
      phoneStr,
      resolvedWhatsapp,
      emailStr,
      lockedCcUpper,
      cityStr,
      areaStr,
      photoStr,
      effectiveStatus,
      effectiveRejectReason || null,
      effectiveMoreDocsNote || null,
      JSON.stringify(mergedRecord),
      createdAtIso,
      nowIso,
      effectiveStatus,
      effectiveRejectReason,
      effectiveMoreDocsNote
    );
    broadcastServerEvent(existingReg ? "partner:approval-updated" : "partner:registered", {
      partner: mergedRecord
    });
    if (serviceId === "delivery") {
      try {
        syncDeliveryRiderFromPartnerPayloadServer({
          id,
          name: String(body.name),
          phone: phoneStr,
          whatsappNumber: resolvedWhatsapp,
          email: emailStr,
          photoUrl: photoStr,
          countryCode: lockedCcUpper,
          city: cityStr,
          area: areaStr,
          lat: syncedLat,
          lng: syncedLng,
          vehicleType: syncedVehicleTypeRaw || "Bike",
          plateNumber: String(regDelPlate || body.plateNumber || ""),
          approvalStatus: effectiveStatus,
          isOnline: resolvedEffectiveOnline
        });
      } catch {
      }
    }
    if (serviceId !== "drive" && serviceId !== "taxi") {
      res.json({ ok: true, synced: true, partner: mergedRecord });
      return;
    }
    const existing = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
    const explicitVeh = syncedVehicleTypeRaw;
    const vehicleType = normalizeVehicleTypeId(
      explicitVeh || (existing?.vehicleType ? String(existing.vehicleType) : ""),
      serviceId === "taxi" ? "car" : "pickup1ton"
    );
    const spec = getResolvedVehicleSpec(vehicleType);
    const lat = syncedLat;
    const lng = syncedLng;
    const isOnlineInt = resolvedEffectiveOnline ? 1 : 0;
    const existingUserCcLower = existing?.countryCode && String(existing.countryCode).trim() ? String(existing.countryCode).trim().toLowerCase() : lockedCcLower;
    if (existing) {
      db.prepare(`
        UPDATE users SET
          name = ?,
          phone = COALESCE(NULLIF(?, ''), phone),
          whatsappNumber = COALESCE(NULLIF(?, ''), whatsappNumber),
          email = COALESCE(NULLIF(?, ''), email),
          photo = COALESCE(NULLIF(?, ''), photo),
          countryCode = ?,
          city = COALESCE(NULLIF(?, ''), city),
          vehicleType = ?,
          vehicleLabel = ?,
          plateNumber = COALESCE(NULLIF(?, ''), plateNumber),
          approvalStatus = ?,
          isOnline = ?,
          currentLat = ?,
          currentLng = ?
        WHERE id = ?
      `).run(
        String(body.name),
        phoneStr,
        resolvedWhatsapp,
        emailStr,
        photoStr,
        existingUserCcLower,
        cityStr,
        vehicleType,
        String(body.vehicleLabel || spec.shortName),
        String(body.plateNumber || ""),
        effectiveStatus,
        isOnlineInt,
        lat,
        lng,
        id
      );
    } else {
      db.prepare(`
        INSERT INTO users (
          id, role, name, phone, whatsappNumber, email, photo, countryCode, language, city,
          vehicleType, vehicleLabel, plateNumber, approvalStatus, isOnline,
          currentLat, currentLng, walletBalance, bonusBalance, rating, createdAt, approvedAt
        ) VALUES (?, 'driver', ?, ?, ?, ?, ?, ?, 'en', ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 4.9, ?, ?)
      `).run(
        id,
        String(body.name),
        phoneStr || "+971 50 0000000",
        resolvedWhatsapp || phoneStr || "",
        emailStr || `${id}@smartchoice.app`,
        photoStr || IMAGES.driverAvatar,
        ccLower,
        cityStr,
        vehicleType,
        String(body.vehicleLabel || spec.shortName),
        String(body.plateNumber || "SC-2026"),
        effectiveStatus,
        isOnlineInt,
        lat,
        lng,
        nowIso,
        effectiveStatus === "approved" ? nowIso : null
      );
    }
    const syncedRow = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
    res.json({
      ok: true,
      synced: true,
      partner: mergedRecord,
      user: { ...syncedRow, isOnline: Boolean(syncedRow.isOnline) }
    });
  });
  app.patch("/api/partners/:id/approval", (req, res) => {
    try {
      const id = String(req.params.id || "").trim();
      const body = req.body || {};
      const allowed = /* @__PURE__ */ new Set([
        "pending",
        "approved",
        "rejected",
        "cancelled",
        "more_docs_requested",
        "blocked",
        "suspended"
      ]);
      const nextStatus = String(body.approvalStatus || "").toLowerCase();
      if (!id || !allowed.has(nextStatus)) {
        res.status(400).json({ error: "Valid partner id and approvalStatus are required." });
        return;
      }
      const reason = String(body.rejectReason ?? body.rejectionReason ?? "").trim();
      const moreDocsNote = String(body.moreDocsRequestNote || "").trim();
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      const sevenDayIso = new Date(Date.now() + 7 * 24 * 60 * 60 * 1e3).toISOString();
      const regRow = db.prepare("SELECT * FROM partner_registrations WHERE id = ?").get(id);
      const userRow = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
      const deliveryRiderRow = db.prepare("SELECT recordJson FROM delivery_riders WHERE id = ?").get(id);
      let parsedDeliveryRider;
      if (deliveryRiderRow?.recordJson) {
        try {
          parsedDeliveryRider = JSON.parse(deliveryRiderRow.recordJson);
        } catch {
          parsedDeliveryRider = void 0;
        }
      }
      if (!regRow && !userRow && !parsedDeliveryRider) {
        res.status(404).json({ error: "Partner registration not found." });
        return;
      }
      if (userRow) {
        if (nextStatus === "approved") {
          db.prepare(
            "UPDATE users SET approvalStatus = ?, autoVerified = 0, isOnline = 1, rejectionReason = NULL, rejectedAt = NULL, approvedAt = COALESCE(approvedAt, ?), featuredUntil = COALESCE(featuredUntil, ?) WHERE id = ?"
          ).run(nextStatus, nowIso, sevenDayIso, id);
        } else if (nextStatus === "rejected" || nextStatus === "cancelled") {
          db.prepare(
            "UPDATE users SET approvalStatus = ?, autoVerified = 0, isOnline = 0, rejectionReason = ?, rejectedAt = ? WHERE id = ?"
          ).run(nextStatus, reason || (nextStatus === "cancelled" ? "Cancelled by Admin" : "Rejected by Admin"), nowIso, id);
        } else {
          db.prepare("UPDATE users SET approvalStatus = ?, autoVerified = 0, isOnline = 0 WHERE id = ?").run(nextStatus, id);
        }
      }
      let updatedRecord = {};
      if (regRow?.recordJson) {
        try {
          updatedRecord = JSON.parse(regRow.recordJson);
        } catch {
          updatedRecord = {};
        }
      } else if (parsedDeliveryRider) {
        updatedRecord = {
          ...parsedDeliveryRider,
          id,
          serviceId: "delivery",
          originalServiceId: "delivery",
          name: String(parsedDeliveryRider.name || "Delivery Rider"),
          mobile: String(parsedDeliveryRider.mobile || parsedDeliveryRider.phone || ""),
          phone: String(parsedDeliveryRider.mobile || parsedDeliveryRider.phone || ""),
          email: String(parsedDeliveryRider.email || ""),
          countryCode: normalizeCountryIso(String(parsedDeliveryRider.countryCode || "AE")),
          city: String(parsedDeliveryRider.city || "Dubai"),
          area: String(parsedDeliveryRider.area || ""),
          photoUrl: String(parsedDeliveryRider.photoUrl || ""),
          createdAt: String(parsedDeliveryRider.createdAtIso || nowIso)
        };
      } else if (userRow) {
        updatedRecord = {
          id,
          serviceId: "drive",
          originalServiceId: "drive",
          name: String(userRow.name || "Partner"),
          mobile: String(userRow.phone || ""),
          phone: String(userRow.phone || ""),
          email: String(userRow.email || ""),
          countryCode: String(userRow.countryCode || "AE").toUpperCase(),
          city: String(userRow.city || ""),
          area: "",
          photoUrl: String(userRow.photo || ""),
          createdAt: String(userRow.createdAt || nowIso)
        };
      }
      updatedRecord = {
        ...updatedRecord,
        id,
        approvalStatus: nextStatus,
        autoVerified: false,
        rejectReason: nextStatus === "rejected" || nextStatus === "cancelled" ? reason || (nextStatus === "cancelled" ? "Cancelled by Admin" : "Rejected by Admin") : "",
        moreDocsRequestNote: nextStatus === "more_docs_requested" ? moreDocsNote : "",
        ...Array.isArray(body.requestedDocs) ? { requestedDocs: body.requestedDocs } : {},
        ...nextStatus === "approved" ? {
          isOnline: typeof updatedRecord.isOnline === "boolean" ? updatedRecord.isOnline : true,
          approvedAt: String(updatedRecord.approvedAt || nowIso),
          featuredUntil: String(updatedRecord.featuredUntil || sevenDayIso)
        } : { isOnline: false },
        updatedAt: nowIso
      };
      if (regRow) {
        db.prepare(`
          UPDATE partner_registrations
          SET approvalStatus = ?, autoVerified = 0, rejectReason = ?, moreDocsRequestNote = ?, recordJson = ?, updatedAtIso = ?
          WHERE id = ?
        `).run(
          nextStatus,
          String(updatedRecord.rejectReason || ""),
          moreDocsNote || null,
          JSON.stringify(updatedRecord),
          nowIso,
          id
        );
      } else {
        db.prepare(`
          INSERT INTO partner_registrations (
            id, serviceId, originalServiceId, name, phone, email, countryCode, city, area,
            photoUrl, approvalStatus, autoVerified, rejectReason, moreDocsRequestNote, recordJson, createdAtIso, updatedAtIso
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)
        `).run(
          id,
          normalizePartnerServiceKey(String(updatedRecord.serviceId || "drive")) || "drive",
          normalizePartnerServiceKey(String(updatedRecord.originalServiceId || updatedRecord.serviceId || "drive")) || "drive",
          String(updatedRecord.name || "Partner"),
          String(updatedRecord.phone || ""),
          String(updatedRecord.email || ""),
          String(updatedRecord.countryCode || "AE"),
          String(updatedRecord.city || ""),
          String(updatedRecord.area || ""),
          String(updatedRecord.photoUrl || ""),
          nextStatus,
          String(updatedRecord.rejectReason || ""),
          moreDocsNote || null,
          JSON.stringify(updatedRecord),
          String(updatedRecord.createdAt || nowIso),
          nowIso
        );
      }
      broadcastServerEvent("partner:approval-updated", { partner: updatedRecord });
      if (normalizePartnerServiceKey(String(updatedRecord.serviceId || "")) === "delivery") {
        try {
          const recRp = updatedRecord.registrationProfile || {};
          const recDel = recRp.deliveryDetails || {};
          const recVehDet = updatedRecord.vehicleDetails || {};
          const preservedVehicle = String(
            recDel.vehicleType || recVehDet.vehicleType || updatedRecord.vehicleType || ""
          ).trim();
          const preservedPlate = String(
            recDel.plateNumber || recVehDet.vehicleNumberPlate || updatedRecord.plateNumber || ""
          ).trim();
          syncDeliveryRiderFromPartnerPayloadServer({
            id,
            name: String(updatedRecord.name || "Delivery Rider"),
            phone: String(updatedRecord.phone || updatedRecord.mobile || ""),
            email: String(updatedRecord.email || ""),
            photoUrl: String(updatedRecord.photoUrl || ""),
            countryCode: String(updatedRecord.countryCode || "AE"),
            city: String(updatedRecord.city || "Dubai"),
            area: String(updatedRecord.area || ""),
            ...preservedVehicle ? { vehicleType: preservedVehicle } : {},
            ...preservedPlate ? { plateNumber: preservedPlate } : {},
            approvalStatus: nextStatus,
            isOnline: nextStatus === "approved" ? Boolean(updatedRecord.isOnline ?? true) : false
          });
        } catch {
        }
      }
      res.json({ ok: true, partner: updatedRecord });
    } catch {
      res.status(500).json({ error: "Could not update partner approval status." });
    }
  });
  app.get("/api/partners/:id/documents", (req, res) => {
    try {
      const id = String(req.params.id || "").trim();
      if (!id) {
        res.status(400).json({ error: "Partner id is required." });
        return;
      }
      const rows = db.prepare("SELECT * FROM partner_documents WHERE partnerId = ? ORDER BY docKey ASC").all(id);
      const byDocKey = /* @__PURE__ */ new Map();
      for (const r of rows) {
        byDocKey.set(r.docKey, {
          partnerId: r.partnerId,
          docKey: r.docKey,
          documentName: r.documentName,
          label: r.label,
          serviceId: r.serviceId,
          storagePath: r.storagePath,
          downloadUrl: r.downloadUrl,
          firebaseLinked: Boolean(r.firebaseLinked),
          status: r.status || "pending",
          ...r.rejectReason ? { rejectReason: r.rejectReason } : {},
          ...r.reviewedAtIso ? { reviewedAt: r.reviewedAtIso } : {},
          updatedAt: r.updatedAtIso
        });
      }
      const regRow = db.prepare("SELECT serviceId, originalServiceId, photoUrl, recordJson, updatedAtIso FROM partner_registrations WHERE id = ?").get(id);
      const riderRow = db.prepare("SELECT recordJson, updatedAtIso FROM delivery_riders WHERE id = ?").get(id);
      const userRow = db.prepare("SELECT photo, customerDocsJson, createdAt FROM users WHERE id = ?").get(id);
      let fullRecord = {};
      if (regRow?.recordJson) {
        try {
          fullRecord = JSON.parse(regRow.recordJson);
        } catch {
          fullRecord = {};
        }
      } else if (riderRow?.recordJson) {
        try {
          fullRecord = JSON.parse(riderRow.recordJson);
        } catch {
          fullRecord = {};
        }
      }
      const serviceId = String(
        regRow?.originalServiceId || regRow?.serviceId || fullRecord.originalServiceId || fullRecord.serviceId || "drive"
      ).trim().toLowerCase();
      const rp = fullRecord.registrationProfile || void 0;
      const fallbackPhotoUrl = String(
        regRow?.photoUrl || fullRecord.photoUrl || userRow?.photo || ""
      ).trim();
      const mergeExtractedDoc = (docKey, label, assetObj, docFileName) => {
        const asset = assetObj && typeof assetObj === "object" ? assetObj : void 0;
        const rawUrl = typeof assetObj === "string" ? assetObj.trim() : String(asset?.firebaseUrl || asset?.url || "").trim();
        if (!rawUrl || rawUrl.startsWith("data:image/svg+xml") || rawUrl.includes("/src/assets/images/")) {
          return;
        }
        const storagePath = String(
          asset?.storagePath || asset?.filePath || `partners/${id}/${serviceId}/${docFileName || `${docKey}.jpg`}`
        ).trim();
        const prev = byDocKey.get(docKey);
        if (!prev) {
          byDocKey.set(docKey, {
            partnerId: id,
            docKey,
            documentName: docFileName || `${docKey}.jpg`,
            label,
            serviceId,
            storagePath,
            downloadUrl: rawUrl,
            firebaseLinked: Boolean(asset?.firebaseLinked) || rawUrl.startsWith("https://"),
            status: "pending",
            updatedAt: String(regRow?.updatedAtIso || riderRow?.updatedAtIso || (/* @__PURE__ */ new Date()).toISOString())
          });
        } else if (!prev.downloadUrl) {
          byDocKey.set(docKey, {
            ...prev,
            downloadUrl: rawUrl,
            storagePath: prev.storagePath || storagePath,
            firebaseLinked: prev.firebaseLinked || Boolean(asset?.firebaseLinked) || rawUrl.startsWith("https://")
          });
        }
      };
      if (rp) {
        mergeExtractedDoc("profile_photo", "Profile Photo", rp.profilePhoto, "profile_photo.jpg");
        mergeExtractedDoc("emirates_id_front", "ID Front Photo", rp.idFrontPhoto, "emirates_id_front.jpg");
        mergeExtractedDoc("emirates_id_back", "ID Back Photo", rp.idBackPhoto, "emirates_id_back.jpg");
        mergeExtractedDoc("passport_photo", "Passport Photo", rp.passportPhoto, "passport_photo.jpg");
        mergeExtractedDoc("driving_license_or_visa", "Driving License / Visa Photo", rp.drivingLicenseOrVisaPhoto, "driving_license_or_visa.jpg");
        mergeExtractedDoc("live_selfie", "Selfie with ID", rp.selfiePhoto, "live_selfie.jpg");
        mergeExtractedDoc("trade_license", "Trade License", rp.tradeLicensePhoto, "trade_license.jpg");
        const docStatuses = rp.documentStatuses;
        if (docStatuses && typeof docStatuses === "object") {
          for (const [k, st] of Object.entries(docStatuses)) {
            if (!st || typeof st !== "object") continue;
            const stUrl = String(st.downloadUrl || "").trim();
            if (stUrl) {
              mergeExtractedDoc(k, k, { url: stUrl, storagePath: st.storagePath }, `${k}.jpg`);
            }
            const existing = byDocKey.get(k);
            if (existing && (st.status === "approved" || st.status === "rejected")) {
              byDocKey.set(k, {
                ...existing,
                status: st.status,
                ...typeof st.rejectReason === "string" && st.rejectReason ? { rejectReason: st.rejectReason } : {}
              });
            }
          }
        }
        const driveDet = rp.driveDetails || rp.taxiDetails;
        if (driveDet) {
          const vehPhotos = driveDet.vehiclePhotos;
          mergeExtractedDoc("selfie_with_car", "Driver Selfie With Car", driveDet.selfieWithCarPhoto, "selfie_with_car.jpg");
          mergeExtractedDoc("driving_license_front", "Driving License - Front", driveDet.drivingLicenseFrontPhoto, "driving_license_front.jpg");
          mergeExtractedDoc("driving_license_back", "Driving License - Back", driveDet.drivingLicenseBackPhoto, "driving_license_back.jpg");
          mergeExtractedDoc("vehicle_registration_front", "Vehicle Registration / Mulkiya", driveDet.mulkiyaFrontPhoto, "vehicle_registration_mulkiya_front.jpg");
          mergeExtractedDoc("vehicle_registration_back", "Vehicle Registration / Mulkiya - Back", driveDet.mulkiyaBackPhoto, "vehicle_registration_mulkiya_back.jpg");
          mergeExtractedDoc("vehicle_front", "Vehicle Photo - Front", vehPhotos?.front, "vehicle_front.jpg");
          mergeExtractedDoc("vehicle_back", "Vehicle Photo - Back", vehPhotos?.back, "vehicle_back.jpg");
          mergeExtractedDoc("vehicle_inside", "Vehicle Photo - Inside", vehPhotos?.inside, "vehicle_inside.jpg");
        }
        const delDet = rp.deliveryDetails;
        if (delDet) {
          mergeExtractedDoc("rider_license", "Rider Driving License Photo", delDet.drivingLicenseFrontPhoto, "rider_license.jpg");
          mergeExtractedDoc("bike_papers", "Vehicle Registration Photo (Mulkiya)", delDet.bikePapersPhoto, "bike_papers.jpg");
        }
        const eatsDet = rp.eatsDetails;
        if (eatsDet) {
          const outArr = Array.isArray(eatsDet.shopOutsidePhotos) ? eatsDet.shopOutsidePhotos : [];
          const inArr = Array.isArray(eatsDet.shopInsidePhotos) ? eatsDet.shopInsidePhotos : [];
          mergeExtractedDoc("bike_papers", "Bike Papers", eatsDet.bikePapersPhoto, "bike_papers.jpg");
          mergeExtractedDoc("trade_license", "Shop Trade License", eatsDet.tradeLicensePhoto, "trade_license.jpg");
          mergeExtractedDoc("food_safety_certificate", "Food Safety Certificate", eatsDet.foodLicensePhoto, "food_safety_certificate.jpg");
          mergeExtractedDoc("shop_outside_1", "Shop Outside Photo 1", outArr[0] || eatsDet.frontPhoto, "shop_outside_1.jpg");
          mergeExtractedDoc("shop_outside_2", "Shop Outside Photo 2", outArr[1], "shop_outside_2.jpg");
          mergeExtractedDoc("shop_inside_1", "Shop Inside / Kitchen Photo 1", inArr[0] || eatsDet.kitchenPhoto, "shop_inside_1.jpg");
          mergeExtractedDoc("shop_inside_2", "Shop Inside / Kitchen Photo 2", inArr[1], "shop_inside_2.jpg");
        }
        const martDet = rp.martDetails;
        if (martDet) {
          const photosArr = Array.isArray(martDet.photos) ? martDet.photos : [];
          mergeExtractedDoc("bike_papers", "Bike Papers", martDet.bikePapersPhoto, "bike_papers.jpg");
          mergeExtractedDoc("trade_license", "Trade License", martDet.tradeLicensePhoto, "trade_license.jpg");
          mergeExtractedDoc("food_safety_certificate", "Food Safety Certificate", martDet.foodLicensePhoto, "food_safety_certificate.jpg");
          mergeExtractedDoc("shop_outside_1", "Shop Photo - Outside", martDet.storeFrontPhoto || photosArr[0], "shop_outside_1.jpg");
          mergeExtractedDoc("shop_inside_1", "Shop Photo - Inside", martDet.storeInsidePhoto || photosArr[1], "shop_inside_1.jpg");
        }
        const mktDet = rp.marketplaceDetails;
        if (mktDet) {
          const photosArr = Array.isArray(mktDet.photos) ? mktDet.photos : [];
          mergeExtractedDoc("trade_license", "Trade License", mktDet.tradeLicensePhoto, "trade_license.jpg");
          mergeExtractedDoc("shop_outside_1", "Shop Photos - Outside", photosArr[0] || mktDet.logo, "shop_outside_1.jpg");
          mergeExtractedDoc("shop_inside_1", "Shop Photos - Inside", photosArr[1], "shop_inside_1.jpg");
        }
        const spaDet = rp.spaDetails;
        if (spaDet) {
          const inArr = Array.isArray(spaDet.insidePhotos) ? spaDet.insidePhotos : [];
          const outArr = Array.isArray(spaDet.outsidePhotos) ? spaDet.outsidePhotos : [];
          const galArr = Array.isArray(spaDet.photos) ? spaDet.photos : [];
          mergeExtractedDoc("trade_license", "Spa / Salon Trade License", spaDet.tradeLicensePhoto, "trade_license.jpg");
          mergeExtractedDoc("spa_inside_1", "Work / Spa Inside Photo 1", inArr[0] || galArr[0], "spa_inside_1.jpg");
          mergeExtractedDoc("spa_inside_2", "Work / Spa Inside Photo 2", inArr[1] || galArr[1], "spa_inside_2.jpg");
          mergeExtractedDoc("spa_inside_3", "Work / Spa Inside Photo 3", inArr[2] || galArr[2], "spa_inside_3.jpg");
          mergeExtractedDoc("spa_inside_4", "Work / Spa Inside Photo 4", inArr[3] || galArr[3], "spa_inside_4.jpg");
          mergeExtractedDoc("spa_outside_1", "Work / Spa Outside Photo 1", outArr[0] || galArr[4], "spa_outside_1.jpg");
          mergeExtractedDoc("spa_outside_2", "Work / Spa Outside Photo 2", outArr[1] || galArr[5], "spa_outside_2.jpg");
        }
        const hsDet = rp.homeServiceDetails;
        if (hsDet) {
          const workArr = Array.isArray(hsDet.workPhotos) ? hsDet.workPhotos : [];
          mergeExtractedDoc("profile_photo", "Profile Photo", hsDet.personalPhoto, "profile_photo.jpg");
          mergeExtractedDoc("tools_photo", "Tools / Equipment Photo", hsDet.toolsPhoto, "tools_photo.jpg");
          mergeExtractedDoc("work_photo_1", "Previous Work Photo 1", workArr[0], "previous_work_1.jpg");
          mergeExtractedDoc("work_photo_2", "Previous Work Photo 2", workArr[1], "previous_work_2.jpg");
        }
      }
      if (fallbackPhotoUrl && !byDocKey.has("profile_photo")) {
        mergeExtractedDoc("profile_photo", "Profile Photo", fallbackPhotoUrl, "profile_photo.jpg");
      }
      const documents = Array.from(byDocKey.values()).sort(
        (a, b) => a.docKey.localeCompare(b.docKey)
      );
      res.json({
        ok: true,
        documents,
        ...rp ? { registrationProfile: rp } : {},
        ...fallbackPhotoUrl ? { fallbackPhotoUrl } : {}
      });
    } catch {
      res.status(500).json({ error: "Could not load partner documents." });
    }
  });
  app.post("/api/partners/:id/documents", (req, res) => {
    try {
      const id = String(req.params.id || "").trim();
      const body = req.body || {};
      if (!id) {
        res.status(400).json({ error: "Partner id is required." });
        return;
      }
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      const serviceId = String(body.serviceId || "drive").trim().toLowerCase();
      const docs = Array.isArray(body.documents) ? body.documents : [];
      const upsertStmt = db.prepare(`
        INSERT INTO partner_documents (
          partnerId, docKey, documentName, label, serviceId,
          storagePath, downloadUrl, firebaseLinked, status,
          rejectReason, reviewedAtIso, updatedAtIso
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
        ON CONFLICT(partnerId, docKey) DO UPDATE SET
          documentName = COALESCE(NULLIF(excluded.documentName, ''), partner_documents.documentName),
          label = COALESCE(NULLIF(excluded.label, ''), partner_documents.label),
          serviceId = excluded.serviceId,
          storagePath = COALESCE(NULLIF(excluded.storagePath, ''), partner_documents.storagePath),
          downloadUrl = COALESCE(NULLIF(excluded.downloadUrl, ''), partner_documents.downloadUrl),
          firebaseLinked = CASE WHEN excluded.firebaseLinked = 1 THEN 1 ELSE partner_documents.firebaseLinked END,
          updatedAtIso = excluded.updatedAtIso
      `);
      for (const docItem of docs) {
        if (!docItem?.docKey) continue;
        upsertStmt.run(
          id,
          String(docItem.docKey),
          String(docItem.documentName || `${docItem.docKey}.jpg`),
          String(docItem.label || docItem.docKey),
          String(docItem.serviceId || serviceId),
          String(docItem.storagePath || `partners/${id}/${serviceId}/${docItem.docKey}.jpg`),
          String(docItem.downloadUrl || ""),
          docItem.firebaseLinked ? 1 : 0,
          docItem.status === "approved" || docItem.status === "rejected" ? docItem.status : "pending",
          docItem.rejectReason ? String(docItem.rejectReason) : null,
          nowIso
        );
      }
      if (body.registrationProfile && typeof body.registrationProfile === "object") {
        const regRow = db.prepare("SELECT recordJson FROM partner_registrations WHERE id = ?").get(id);
        if (regRow?.recordJson) {
          try {
            const parsed = JSON.parse(regRow.recordJson);
            const updatedRecord = {
              ...parsed,
              registrationProfile: {
                ...parsed.registrationProfile || {},
                ...body.registrationProfile
              },
              updatedAt: nowIso
            };
            db.prepare("UPDATE partner_registrations SET recordJson = ?, updatedAtIso = ? WHERE id = ?").run(JSON.stringify(updatedRecord), nowIso, id);
            broadcastServerEvent("partner:approval-updated", { partner: updatedRecord });
          } catch {
          }
        }
      }
      res.json({ ok: true, savedCount: docs.length });
    } catch {
      res.status(500).json({ error: "Could not save partner documents." });
    }
  });
  app.get("/api/users/:id/documents", (req, res) => {
    try {
      const id = String(req.params.id || "").trim();
      if (!id) {
        res.status(400).json({ error: "User id is required." });
        return;
      }
      const rows = db.prepare("SELECT * FROM customer_documents WHERE userId = ? ORDER BY docKey ASC").all(id);
      const byDocKey = /* @__PURE__ */ new Map();
      for (const r of rows) {
        byDocKey.set(r.docKey, {
          partnerId: r.userId,
          userId: r.userId,
          docKey: r.docKey,
          documentName: r.documentName,
          label: r.label,
          serviceId: r.serviceId || "customer",
          storagePath: r.storagePath,
          downloadUrl: r.downloadUrl,
          firebaseLinked: Boolean(r.firebaseLinked),
          status: r.status || "pending",
          ...r.rejectReason ? { rejectReason: r.rejectReason } : {},
          ...r.reviewedAtIso ? { reviewedAt: r.reviewedAtIso } : {},
          updatedAt: r.updatedAtIso
        });
      }
      const userRow = db.prepare("SELECT photo, customerDocsJson, createdAt FROM users WHERE id = ?").get(id);
      if (userRow?.customerDocsJson) {
        try {
          const parsedDocs = JSON.parse(userRow.customerDocsJson);
          const docMap = parsedDocs.documents && typeof parsedDocs.documents === "object" ? parsedDocs.documents : parsedDocs;
          for (const [k, val] of Object.entries(docMap)) {
            if (typeof val === "string" && val.trim() && !byDocKey.has(k)) {
              byDocKey.set(k, {
                partnerId: id,
                userId: id,
                docKey: k,
                documentName: `${k}.jpg`,
                label: k,
                serviceId: "customer",
                storagePath: `users/${id}/customer/${k}.jpg`,
                downloadUrl: val.trim(),
                firebaseLinked: val.trim().startsWith("https://"),
                status: "pending",
                updatedAt: userRow.createdAt || (/* @__PURE__ */ new Date()).toISOString()
              });
            }
          }
        } catch {
        }
      }
      res.json({ ok: true, documents: Array.from(byDocKey.values()) });
    } catch {
      res.status(500).json({ error: "Could not load customer documents." });
    }
  });
  app.post("/api/users/:id/documents", (req, res) => {
    try {
      const id = String(req.params.id || "").trim();
      const body = req.body || {};
      if (!id) {
        res.status(400).json({ error: "User id is required." });
        return;
      }
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      const docs = Array.isArray(body.documents) ? body.documents : [];
      const upsertStmt = db.prepare(`
        INSERT INTO customer_documents (
          userId, docKey, documentName, label, serviceId,
          storagePath, downloadUrl, firebaseLinked, status,
          rejectReason, reviewedAtIso, updatedAtIso
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
        ON CONFLICT(userId, docKey) DO UPDATE SET
          documentName = COALESCE(NULLIF(excluded.documentName, ''), customer_documents.documentName),
          label = COALESCE(NULLIF(excluded.label, ''), customer_documents.label),
          serviceId = excluded.serviceId,
          storagePath = COALESCE(NULLIF(excluded.storagePath, ''), customer_documents.storagePath),
          downloadUrl = COALESCE(NULLIF(excluded.downloadUrl, ''), customer_documents.downloadUrl),
          firebaseLinked = CASE WHEN excluded.firebaseLinked = 1 THEN 1 ELSE customer_documents.firebaseLinked END,
          updatedAtIso = excluded.updatedAtIso
      `);
      for (const docItem of docs) {
        if (!docItem?.docKey) continue;
        upsertStmt.run(
          id,
          String(docItem.docKey),
          String(docItem.documentName || `${docItem.docKey}.jpg`),
          String(docItem.label || docItem.docKey),
          String(docItem.serviceId || "customer"),
          String(docItem.storagePath || `users/${id}/customer/${docItem.docKey}.jpg`),
          String(docItem.downloadUrl || ""),
          docItem.firebaseLinked ? 1 : 0,
          docItem.status === "approved" || docItem.status === "rejected" ? docItem.status : "pending",
          docItem.rejectReason ? String(docItem.rejectReason) : null,
          nowIso
        );
      }
      const userRow = db.prepare("SELECT customerDocsJson FROM users WHERE id = ?").get(id);
      if (userRow) {
        let prevDocs = {};
        if (userRow.customerDocsJson) {
          try {
            prevDocs = JSON.parse(String(userRow.customerDocsJson));
          } catch {
            prevDocs = {};
          }
        }
        const docsMap = {
          ...prevDocs.documents || {}
        };
        for (const docItem of docs) {
          if (docItem?.docKey && docItem.downloadUrl) {
            docsMap[String(docItem.docKey)] = String(docItem.downloadUrl);
          }
        }
        db.prepare("UPDATE users SET customerDocsJson = ? WHERE id = ?").run(
          JSON.stringify({ ...prevDocs, documents: docsMap }),
          id
        );
      }
      res.json({ ok: true, savedCount: docs.length });
    } catch {
      res.status(500).json({ error: "Could not save customer documents." });
    }
  });
  app.patch("/api/users/:id/documents/:docKey/decision", (req, res) => {
    try {
      const id = String(req.params.id || "").trim();
      const docKey = String(req.params.docKey || "").trim();
      const body = req.body || {};
      const nextStatus = String(body.status || "").toLowerCase();
      if (!id || !docKey || !["pending", "approved", "rejected"].includes(nextStatus)) {
        res.status(400).json({ error: "Valid user id, docKey, and status are required." });
        return;
      }
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      const cleanReason = nextStatus === "rejected" ? String(body.rejectReason || "Rejected by Admin").trim() : "";
      const existingDoc = db.prepare("SELECT storagePath, firebaseLinked FROM customer_documents WHERE userId = ? AND docKey = ?").get(id, docKey);
      const resolvedStoragePath = String(
        body.storagePath || existingDoc?.storagePath || `users/${id}/customer/${docKey}.jpg`
      );
      const resolvedFirebaseLinked = String(body.downloadUrl || "").startsWith("https://") || Boolean(existingDoc?.firebaseLinked) ? 1 : 0;
      db.prepare(`
        INSERT INTO customer_documents (
          userId, docKey, documentName, label, serviceId,
          storagePath, downloadUrl, firebaseLinked, status,
          rejectReason, reviewedAtIso, updatedAtIso
        ) VALUES (?, ?, ?, ?, 'customer', ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(userId, docKey) DO UPDATE SET
          status = excluded.status,
          rejectReason = excluded.rejectReason,
          reviewedAtIso = excluded.reviewedAtIso,
          downloadUrl = COALESCE(NULLIF(excluded.downloadUrl, ''), customer_documents.downloadUrl),
          storagePath = COALESCE(NULLIF(excluded.storagePath, ''), customer_documents.storagePath),
          firebaseLinked = CASE WHEN excluded.firebaseLinked = 1 THEN 1 ELSE customer_documents.firebaseLinked END,
          updatedAtIso = excluded.updatedAtIso
      `).run(
        id,
        docKey,
        `${docKey}.jpg`,
        docKey,
        resolvedStoragePath,
        String(body.downloadUrl || ""),
        resolvedFirebaseLinked,
        nextStatus,
        cleanReason || null,
        nowIso,
        nowIso
      );
      res.json({ ok: true, userId: id, docKey, status: nextStatus, rejectReason: cleanReason, reviewedAt: nowIso });
    } catch {
      res.status(500).json({ error: "Could not update customer document decision." });
    }
  });
  app.get("/api/app/notifications", (req, res) => {
    try {
      const userId = String(req.query.userId || "").trim();
      const role = String(req.query.role || "").trim();
      let rows = [];
      if (userId && role) {
        rows = db.prepare("SELECT * FROM app_notifications WHERE userId = ? AND role = ? ORDER BY createdAt DESC LIMIT 50").all(userId, role);
      } else if (userId) {
        rows = db.prepare("SELECT * FROM app_notifications WHERE userId = ? ORDER BY createdAt DESC LIMIT 50").all(userId);
      } else {
        rows = db.prepare("SELECT * FROM app_notifications ORDER BY createdAt DESC LIMIT 100").all();
      }
      const notifications = rows.map((n) => ({
        id: String(n.id || ""),
        userId: String(n.userId || ""),
        role: String(n.role || ""),
        type: String(n.kind || "info"),
        title: String(n.title || ""),
        message: String(n.message || ""),
        whatsappSent: Boolean(n.whatsappSent),
        createdAt: String(n.createdAt || ""),
        readAt: n.readAt ? String(n.readAt) : null
      }));
      res.json({ ok: true, notifications });
    } catch {
      res.status(500).json({ error: "Could not load notifications." });
    }
  });
  function inspectImageDataUrlBinary(dataUrl) {
    const raw = String(dataUrl || "").trim();
    if (!raw.startsWith("data:image/")) {
      return { isDataUrl: false, valid: true };
    }
    const commaIdx = raw.indexOf(",");
    if (commaIdx === -1) {
      return { isDataUrl: true, valid: false, issue: "corrupted" };
    }
    const header = raw.slice(5, commaIdx).split(";")[0] || "image/jpeg";
    const b64 = raw.slice(commaIdx + 1).replace(/\s/g, "");
    let buf;
    try {
      buf = Buffer.from(b64, "base64");
    } catch {
      return { isDataUrl: true, valid: false, issue: "corrupted" };
    }
    if (buf.length < 1800) {
      return { isDataUrl: true, valid: false, bytes: buf.length, issue: "blurry or too low quality" };
    }
    let width = 0;
    let height = 0;
    const isPng = buf.length >= 24 && buf[0] === 137 && buf[1] === 80 && buf[2] === 78 && buf[3] === 71;
    const isJpeg = buf.length >= 4 && buf[0] === 255 && buf[1] === 216 && buf[2] === 255;
    const isGif = buf.length >= 10 && buf.subarray(0, 3).toString("ascii") === "GIF";
    const isWebp = buf.length >= 30 && buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP";
    if (!isPng && !isJpeg && !isGif && !isWebp) {
      return { isDataUrl: true, valid: false, bytes: buf.length, issue: "wrong file format or unreadable" };
    }
    if (isPng) {
      width = buf.readUInt32BE(16);
      height = buf.readUInt32BE(20);
    } else if (isGif) {
      width = buf.readUInt16LE(6);
      height = buf.readUInt16LE(8);
    } else if (isJpeg) {
      let pos = 2;
      while (pos + 9 < buf.length) {
        if (buf[pos] !== 255) break;
        const marker = buf[pos + 1];
        if (marker === 192 || marker === 193 || marker === 194) {
          height = buf.readUInt16BE(pos + 5);
          width = buf.readUInt16BE(pos + 7);
          break;
        }
        const segLen = buf.readUInt16BE(pos + 2);
        if (segLen < 2) break;
        pos += 2 + segLen;
      }
    } else if (isWebp) {
      const chunkHeader = buf.subarray(12, 16).toString("ascii");
      if (chunkHeader === "VP8X" && buf.length >= 30) {
        width = 1 + (buf[24] | buf[25] << 8 | buf[26] << 16);
        height = 1 + (buf[27] | buf[28] << 8 | buf[29] << 16);
      } else if (chunkHeader === "VP8 " && buf.length >= 30) {
        width = buf.readUInt16LE(26) & 16383;
        height = buf.readUInt16LE(28) & 16383;
      }
    }
    if (width > 0 && width < 160 || height > 0 && height < 120) {
      return {
        isDataUrl: true,
        valid: false,
        mimeType: header,
        bytes: buf.length,
        width,
        height,
        issue: "blurry / low resolution"
      };
    }
    return {
      isDataUrl: true,
      valid: true,
      mimeType: header,
      base64Data: b64,
      bytes: buf.length,
      width,
      height
    };
  }
  app.post("/api/documents/auto-verify", async (req, res) => {
    try {
      const body = req.body || {};
      const role = body.role === "customer" ? "customer" : "partner";
      const userId = String(body.userId || "").trim();
      if (!userId) {
        res.status(400).json({ error: "userId is required for document auto verification." });
        return;
      }
      const settings = getSettings();
      const mc = mergeMasterConfig(settings.masterConfig);
      if (!mc.autoVerifyDocuments) {
        res.json({
          ok: true,
          skippedManual: true,
          decision: "auto_verified",
          autoVerified: true,
          approvalStatus: "approved"
        });
        return;
      }
      const docs = Array.isArray(body.documents) ? body.documents : [];
      const todayIso = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      const sevenDayIso = new Date(Date.now() + 7 * 24 * 60 * 60 * 1e3).toISOString();
      const failedDocKeys = [];
      const failureMessages = [];
      const inlineVisionCandidates = [];
      for (const doc of docs) {
        const label = String(doc.docType || doc.docKey || "Document").trim();
        const url = String(doc.asset?.url || doc.asset?.firebaseUrl || "").trim();
        const filePath = String(doc.asset?.filePath || "").trim();
        const hasAsset = Boolean(url || filePath);
        if (!hasAsset) {
          if (doc.required !== false) {
            failedDocKeys.push(doc.docKey);
            failureMessages.push(`Your ${label} photo is missing, please upload a clear photo`);
          }
          continue;
        }
        if (doc.expiryDate && /^\d{4}-\d{2}-\d{2}$/.test(doc.expiryDate.trim())) {
          if (doc.expiryDate.trim() < todayIso) {
            failedDocKeys.push(doc.docKey);
            failureMessages.push(
              `Your ${label} is expired (${doc.expiryDate.trim()}), please upload a valid unexpired document`
            );
            continue;
          }
        }
        const blurScore = Number(doc.asset?.blurScore);
        const reportedW = Number(doc.asset?.width);
        const reportedH = Number(doc.asset?.height);
        if (Number.isFinite(blurScore) && blurScore > 0 && blurScore < 12 || Number.isFinite(reportedW) && reportedW > 0 && reportedW < 160 || Number.isFinite(reportedH) && reportedH > 0 && reportedH < 120) {
          failedDocKeys.push(doc.docKey);
          failureMessages.push(`Your ${label} photo is blurry, please re-upload clear photo`);
          continue;
        }
        const binaryCheck = inspectImageDataUrlBinary(url);
        if (binaryCheck.isDataUrl && !binaryCheck.valid) {
          failedDocKeys.push(doc.docKey);
          failureMessages.push(
            `Your ${label} photo is ${binaryCheck.issue || "blurry or corrupted"}, please re-upload clear photo`
          );
          continue;
        }
        if (binaryCheck.isDataUrl && binaryCheck.mimeType && binaryCheck.base64Data) {
          inlineVisionCandidates.push({
            docKey: doc.docKey,
            docType: label,
            mimeType: binaryCheck.mimeType,
            base64Data: binaryCheck.base64Data
          });
        }
      }
      const geminiApiKey = process.env.GEMINI_API_KEY?.trim();
      if (failureMessages.length === 0 && geminiApiKey && inlineVisionCandidates.length > 0) {
        try {
          const ai = new GoogleGenAI({
            apiKey: geminiApiKey,
            httpOptions: {
              headers: {
                "User-Agent": "aistudio-build"
              }
            }
          });
          const parts = [
            {
              text: `You are an automated KYC document verifier. Today is ${todayIso}. Inspect each uploaded document image below in order and check for:
1) Blurry, unreadable, blank, dark, or heavily cropped photo.
2) Wrong document (e.g., selfie/blank screen/random object instead of the stated document type like ID/CNIC, Driving License, Vehicle Papers/Mulkiya, Shop Photo, or Certificate).
3) Clearly expired document date printed on the card/paper.
Return JSON with "allPassed" (boolean) and "issues" array containing any failed item with docKey, issueType ("blurry"|"wrong_document"|"expired"|"missing"), and a concise user-facing reason like "Your License photo is blurry, please re-upload clear photo".`
            }
          ];
          for (const candidate of inlineVisionCandidates.slice(0, 6)) {
            parts.push({ text: `Document slot: docKey="${candidate.docKey}", expectedType="${candidate.docType}"` });
            parts.push({
              inlineData: {
                mimeType: candidate.mimeType,
                data: candidate.base64Data
              }
            });
          }
          const aiResponse = await ai.models.generateContent({
            model: "gemini-4-hydrogen",
            contents: { parts },
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  allPassed: { type: Type.BOOLEAN },
                  issues: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        docKey: { type: Type.STRING },
                        issueType: { type: Type.STRING },
                        reason: { type: Type.STRING }
                      },
                      required: ["docKey", "reason"]
                    }
                  }
                },
                required: ["allPassed", "issues"]
              }
            }
          });
          const parsedAi = JSON.parse((aiResponse.text ?? '{"allPassed":true,"issues":[]}').trim());
          if (parsedAi && parsedAi.allPassed === false && Array.isArray(parsedAi.issues)) {
            for (const issue of parsedAi.issues) {
              if (issue.docKey) failedDocKeys.push(issue.docKey);
              if (issue.reason) failureMessages.push(issue.reason);
            }
          }
        } catch (aiErr) {
          console.error("Gemini document inspection error:", aiErr);
          const msg = aiErr instanceof Error ? aiErr.message : "Document verification AI service failed.";
          res.status(502).json({
            ok: false,
            error: `Document verification service failed: ${msg}`
          });
          return;
        }
      }
      const uniqueFailedKeys = Array.from(new Set(failedDocKeys));
      const rejectReason = failureMessages.join(". ");
      const passed = failureMessages.length === 0;
      const appName = (mc.appName || "SMART DRIVE").toUpperCase();
      if (role === "customer") {
        const custRow = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
        const custName = String(body.name || custRow?.name || "Customer");
        const custPhone = String(body.mobile || custRow?.phone || "");
        const nextStatus2 = passed ? "approved" : "rejected";
        let existingDocsObj = {};
        if (custRow?.customerDocsJson) {
          try {
            existingDocsObj = JSON.parse(String(custRow.customerDocsJson));
          } catch {
            existingDocsObj = {};
          }
        }
        const mergedDocsObj = {
          ...existingDocsObj,
          ...body.customerDocs && typeof body.customerDocs === "object" ? body.customerDocs : {}
        };
        const docsJsonStr = Object.keys(mergedDocsObj).length > 0 ? JSON.stringify(mergedDocsObj) : null;
        if (custRow) {
          if (passed) {
            db.prepare(`
              UPDATE users
              SET approvalStatus = 'approved',
                  autoVerified = 1,
                  autoVerifyCheckedAt = ?,
                  isOnline = 1,
                  rejectionReason = NULL,
                  rejectedAt = NULL,
                  approvedAt = COALESCE(approvedAt, ?),
                  customerDocsJson = COALESCE(?, customerDocsJson)
              WHERE id = ?
            `).run(nowIso, nowIso, docsJsonStr, userId);
          } else {
            db.prepare(`
              UPDATE users
              SET approvalStatus = 'rejected',
                  autoVerified = 0,
                  autoVerifyCheckedAt = ?,
                  isOnline = 0,
                  rejectionReason = ?,
                  rejectedAt = ?,
                  customerDocsJson = COALESCE(?, customerDocsJson)
              WHERE id = ?
            `).run(nowIso, rejectReason, nowIso, docsJsonStr, userId);
          }
        }
        const notifText2 = passed ? `Congratulations ${custName}! Your documents are Auto Verified and your Customer account is Approved.` : `${rejectReason}`;
        const waRes2 = custPhone ? await sendWhatsAppTextMessage(custPhone, `${appName}: ${notifText2}`, settings) : { ok: false, messageId: void 0 };
        const notifId2 = `notif_av_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        db.prepare(`
          INSERT INTO app_notifications (id, userId, role, title, message, kind, whatsappSent, whatsappMessageId, createdAt, readAt)
          VALUES (?, ?, 'customer', ?, ?, ?, ?, ?, ?, NULL)
        `).run(
          notifId2,
          userId,
          passed ? "Auto Verified \u2713" : "Document Rejected \u2014 Re-upload Required",
          notifText2,
          passed ? "approval" : "rejection",
          waRes2.ok ? 1 : 0,
          waRes2.messageId || null,
          nowIso
        );
        const updatedRow = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
        const custIso = normalizeCountryIso(String(updatedRow?.countryCode || body.countryCode || "AE"));
        const customerPayload = {
          id: userId,
          name: String(updatedRow?.name || custName),
          mobile: String(updatedRow?.phone || custPhone),
          phone: String(updatedRow?.phone || custPhone),
          email: updatedRow?.email ? String(updatedRow.email) : "",
          photoUrl: updatedRow?.photo ? String(updatedRow.photo) : "",
          countryCode: custIso,
          customerCountry: getCountryDisplayName(custIso),
          customerCountryCode: getCountryDialCode(custIso),
          approvalStatus: nextStatus2,
          autoVerified: passed,
          autoVerifyCheckedAt: nowIso,
          ...mergedDocsObj,
          rejectReason: passed ? void 0 : rejectReason,
          approvedAt: passed ? String(updatedRow?.approvedAt || nowIso) : void 0,
          createdAt: String(updatedRow?.createdAt || nowIso)
        };
        broadcastServerEvent("customer:approval-updated", { customer: customerPayload });
        res.json({
          ok: true,
          decision: passed ? "auto_verified" : "rejected",
          autoVerified: passed,
          approvalStatus: nextStatus2,
          rejectReason: passed ? void 0 : rejectReason,
          failedDocKeys: uniqueFailedKeys,
          checkedAt: nowIso,
          whatsappSent: Boolean(waRes2.ok),
          customer: customerPayload
        });
        return;
      }
      const regRow = db.prepare("SELECT * FROM partner_registrations WHERE id = ?").get(userId);
      const userRow = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
      const partnerName = String(body.name || regRow?.name || userRow?.name || "Partner");
      const partnerPhone = String(body.mobile || regRow?.phone || userRow?.phone || "");
      const nextStatus = passed ? "approved" : "rejected";
      if (userRow) {
        if (passed) {
          db.prepare(`
            UPDATE users
            SET approvalStatus = 'approved',
                autoVerified = 1,
                autoVerifyCheckedAt = ?,
                isOnline = 1,
                rejectionReason = NULL,
                rejectedAt = NULL,
                approvedAt = COALESCE(approvedAt, ?),
                featuredUntil = COALESCE(featuredUntil, ?)
            WHERE id = ?
          `).run(nowIso, nowIso, sevenDayIso, userId);
        } else {
          db.prepare(`
            UPDATE users
            SET approvalStatus = 'rejected',
                autoVerified = 0,
                autoVerifyCheckedAt = ?,
                isOnline = 0,
                rejectionReason = ?,
                rejectedAt = ?
            WHERE id = ?
          `).run(nowIso, rejectReason, nowIso, userId);
        }
      }
      let parsedRecord = {};
      if (regRow?.recordJson) {
        try {
          parsedRecord = JSON.parse(regRow.recordJson);
        } catch {
          parsedRecord = {};
        }
      }
      const nextRegProfile = body.registrationProfile || parsedRecord.registrationProfile;
      const updatedPartnerRecord = {
        ...parsedRecord,
        id: userId,
        serviceId: regRow?.serviceId || body.serviceId || String(parsedRecord.serviceId || "drive"),
        originalServiceId: regRow?.originalServiceId || String(parsedRecord.originalServiceId || body.serviceId || "drive"),
        name: partnerName,
        mobile: partnerPhone,
        phone: partnerPhone,
        countryCode: normalizeCountryIso(String(regRow?.countryCode || body.countryCode || "AE")),
        approvalStatus: nextStatus,
        autoVerified: passed,
        autoVerifyCheckedAt: nowIso,
        rejectReason: passed ? "" : rejectReason,
        moreDocsRequestNote: "",
        ...nextRegProfile ? { registrationProfile: nextRegProfile } : {},
        ...passed ? {
          approvedAt: String(parsedRecord.approvedAt || nowIso),
          featuredUntil: String(parsedRecord.featuredUntil || sevenDayIso)
        } : {},
        updatedAt: nowIso
      };
      if (regRow) {
        db.prepare(`
          UPDATE partner_registrations
          SET approvalStatus = ?,
              autoVerified = ?,
              autoVerifyCheckedAt = ?,
              rejectReason = ?,
              moreDocsRequestNote = NULL,
              recordJson = ?,
              updatedAtIso = ?
          WHERE id = ?
        `).run(
          nextStatus,
          passed ? 1 : 0,
          nowIso,
          passed ? "" : rejectReason,
          JSON.stringify(updatedPartnerRecord),
          nowIso,
          userId
        );
      }
      if (passed) {
        db.prepare(
          "UPDATE partner_documents SET status = 'approved', rejectReason = NULL, reviewedAtIso = ? WHERE partnerId = ?"
        ).run(nowIso, userId);
      } else if (uniqueFailedKeys.length > 0) {
        const failDocStmt = db.prepare(
          "UPDATE partner_documents SET status = 'rejected', rejectReason = ?, reviewedAtIso = ? WHERE partnerId = ? AND docKey = ?"
        );
        for (const dk of uniqueFailedKeys) {
          failDocStmt.run(rejectReason, nowIso, userId, dk);
        }
      }
      const notifText = passed ? `Congratulations ${partnerName}! Your documents passed Auto Verification ("Auto Verified"). Your Partner account is now Approved and ready.` : `${rejectReason}`;
      const waRes = partnerPhone ? await sendWhatsAppTextMessage(partnerPhone, `${appName}: ${notifText}`, settings) : { ok: false, messageId: void 0 };
      const notifId = `notif_av_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      db.prepare(`
        INSERT INTO app_notifications (id, userId, role, title, message, kind, whatsappSent, whatsappMessageId, createdAt, readAt)
        VALUES (?, ?, 'partner', ?, ?, ?, ?, ?, ?, NULL)
      `).run(
        notifId,
        userId,
        passed ? "Auto Verified \u2713" : "Document Rejected \u2014 Re-upload Required",
        notifText,
        passed ? "approval" : "rejection",
        waRes.ok ? 1 : 0,
        waRes.messageId || null,
        nowIso
      );
      broadcastServerEvent("partner:approval-updated", { partner: updatedPartnerRecord });
      res.json({
        ok: true,
        decision: passed ? "auto_verified" : "rejected",
        autoVerified: passed,
        approvalStatus: nextStatus,
        rejectReason: passed ? void 0 : rejectReason,
        failedDocKeys: uniqueFailedKeys,
        checkedAt: nowIso,
        whatsappSent: Boolean(waRes.ok),
        partner: updatedPartnerRecord
      });
    } catch (err) {
      console.error("Auto verify error:", err);
      if (!res.headersSent) {
        res.status(500).json({ error: "Unable to auto-verify documents right now." });
      }
    }
  });
  function runServerSixHourDocAutoApproveSweep(forceIncludeRecent = false) {
    const settings = getSettings();
    const mc = mergeMasterConfig(settings.masterConfig);
    if (mc.autoApproveDocs6Hours === false && !forceIncludeRecent) {
      return { approvedPartners: 0, approvedCustomers: 0, approvedDocs: 0, totalApproved: 0 };
    }
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const sevenDayIso = new Date(nowMs + 7 * 24 * 60 * 60 * 1e3).toISOString();
    const hours = Math.max(1, Number(mc.autoApproveHours ?? 6));
    const cutoffMs = hours * 60 * 60 * 1e3;
    let approvedPartners = 0;
    let approvedCustomers = 0;
    let approvedDocs = 0;
    const pendingRegs = db.prepare(
      "SELECT id, serviceId, originalServiceId, name, phone, countryCode, createdAtIso, updatedAtIso, recordJson FROM partner_registrations WHERE approvalStatus IN ('pending', 'more_docs_requested')"
    ).all();
    for (const reg of pendingRegs) {
      const ts = Date.parse(reg.createdAtIso || reg.updatedAtIso || "");
      const isDue = forceIncludeRecent || Number.isFinite(ts) && nowMs - ts >= cutoffMs;
      if (!isDue) continue;
      let parsed = {};
      if (reg.recordJson) {
        try {
          parsed = JSON.parse(reg.recordJson);
        } catch {
          parsed = {};
        }
      }
      const nextRec = {
        ...parsed,
        id: reg.id,
        serviceId: reg.serviceId || String(parsed.serviceId || "drive"),
        originalServiceId: reg.originalServiceId || String(parsed.originalServiceId || reg.serviceId || "drive"),
        name: reg.name || String(parsed.name || "Partner"),
        mobile: reg.phone || String(parsed.mobile || ""),
        phone: reg.phone || String(parsed.phone || ""),
        countryCode: normalizeCountryIso(String(reg.countryCode || parsed.countryCode || "AE")),
        approvalStatus: "approved",
        autoVerified: true,
        autoVerifyCheckedAt: nowIso,
        approvedAt: String(parsed.approvedAt || nowIso),
        featuredUntil: String(parsed.featuredUntil || sevenDayIso),
        rejectReason: "",
        moreDocsRequestNote: "",
        updatedAt: nowIso
      };
      db.prepare(`
        UPDATE partner_registrations
        SET approvalStatus = 'approved',
            autoVerified = 1,
            autoVerifyCheckedAt = ?,
            rejectReason = '',
            moreDocsRequestNote = NULL,
            recordJson = ?,
            updatedAtIso = ?
        WHERE id = ?
      `).run(nowIso, JSON.stringify(nextRec), nowIso, reg.id);
      const docUpdate = db.prepare(
        "UPDATE partner_documents SET status = 'approved', rejectReason = NULL, reviewedAtIso = ? WHERE partnerId = ? AND status = 'pending'"
      ).run(nowIso, reg.id);
      approvedDocs += Number(docUpdate.changes || 0);
      approvedPartners += 1;
      broadcastServerEvent("partner:approval-updated", { partner: nextRec });
    }
    const pendingUsers = db.prepare(
      "SELECT id, role, name, phone, email, createdAt FROM users WHERE approvalStatus IN ('pending', 'more_docs_requested')"
    ).all();
    for (const u of pendingUsers) {
      const ts = Date.parse(u.createdAt || "");
      const isDue = forceIncludeRecent || Number.isFinite(ts) && nowMs - ts >= cutoffMs;
      if (!isDue) continue;
      db.prepare(`
        UPDATE users
        SET approvalStatus = 'approved',
            autoVerified = 1,
            autoVerifyCheckedAt = ?,
            isOnline = CASE WHEN role = 'driver' THEN 1 ELSE isOnline END,
            rejectionReason = NULL,
            rejectedAt = NULL,
            approvedAt = COALESCE(approvedAt, ?),
            featuredUntil = COALESCE(featuredUntil, ?)
        WHERE id = ?
      `).run(nowIso, nowIso, sevenDayIso, u.id);
      if (u.role === "customer") {
        const cDocRes = db.prepare(
          "UPDATE customer_documents SET status = 'approved', rejectReason = NULL, reviewedAtIso = ? WHERE userId = ? AND status = 'pending'"
        ).run(nowIso, u.id);
        approvedDocs += Number(cDocRes.changes || 0);
        approvedCustomers += 1;
        broadcastServerEvent("customer:approval-updated", {
          customer: {
            id: u.id,
            name: u.name,
            mobile: u.phone || "",
            approvalStatus: "approved",
            autoVerified: true,
            autoVerifyCheckedAt: nowIso,
            approvedAt: nowIso
          }
        });
      } else {
        const pDocRes = db.prepare(
          "UPDATE partner_documents SET status = 'approved', rejectReason = NULL, reviewedAtIso = ? WHERE partnerId = ? AND status = 'pending'"
        ).run(nowIso, u.id);
        approvedDocs += Number(pDocRes.changes || 0);
        approvedPartners += 1;
      }
    }
    const pendingRiders = db.prepare("SELECT id, recordJson, updatedAtIso FROM delivery_riders WHERE approvalStatus = 'pending'").all();
    for (const r of pendingRiders) {
      const ts = Date.parse(r.updatedAtIso || "");
      const isDue = forceIncludeRecent || Number.isFinite(ts) && nowMs - ts >= cutoffMs;
      if (!isDue) continue;
      let parsed = {};
      try {
        parsed = JSON.parse(r.recordJson || "{}");
      } catch {
        parsed = {};
      }
      const nextRider = {
        ...parsed,
        approvalStatus: "approved",
        autoVerified: true,
        autoVerifyCheckedAt: nowIso,
        updatedAtIso: nowIso
      };
      db.prepare(
        "UPDATE delivery_riders SET approvalStatus = 'approved', isOnline = 1, recordJson = ?, updatedAtIso = ? WHERE id = ?"
      ).run(JSON.stringify(nextRider), nowIso, r.id);
      approvedPartners += 1;
    }
    const pendingPartnerDocs = db.prepare("SELECT partnerId, docKey, updatedAtIso FROM partner_documents WHERE status = 'pending'").all();
    for (const d of pendingPartnerDocs) {
      const ts = Date.parse(d.updatedAtIso || "");
      if (forceIncludeRecent || Number.isFinite(ts) && nowMs - ts >= cutoffMs) {
        db.prepare(
          "UPDATE partner_documents SET status = 'approved', rejectReason = NULL, reviewedAtIso = ? WHERE partnerId = ? AND docKey = ?"
        ).run(nowIso, d.partnerId, d.docKey);
        approvedDocs += 1;
      }
    }
    const pendingCustDocs = db.prepare("SELECT userId, docKey, updatedAtIso FROM customer_documents WHERE status = 'pending'").all();
    for (const d of pendingCustDocs) {
      const ts = Date.parse(d.updatedAtIso || "");
      if (forceIncludeRecent || Number.isFinite(ts) && nowMs - ts >= cutoffMs) {
        db.prepare(
          "UPDATE customer_documents SET status = 'approved', rejectReason = NULL, reviewedAtIso = ? WHERE userId = ? AND docKey = ?"
        ).run(nowIso, d.userId, d.docKey);
        approvedDocs += 1;
      }
    }
    return {
      approvedPartners,
      approvedCustomers,
      approvedDocs,
      totalApproved: approvedPartners + approvedCustomers
    };
  }
  app.post("/api/admin/auto-approve-6h-docs", (req, res) => {
    try {
      const body = req.body || {};
      const summary = runServerSixHourDocAutoApproveSweep(Boolean(body.forceIncludeRecent));
      res.json({ ok: true, ...summary });
    } catch (err) {
      console.error("6-hour auto-approve sweep error:", err);
      res.status(500).json({ error: "Unable to auto-approve pending documents." });
    }
  });
  app.patch("/api/partners/:id/documents/:docKey/decision", (req, res) => {
    try {
      const id = String(req.params.id || "").trim();
      const docKey = String(req.params.docKey || "").trim();
      const body = req.body || {};
      const nextStatus = String(body.status || "").toLowerCase();
      if (!id || !docKey || !["pending", "approved", "rejected"].includes(nextStatus)) {
        res.status(400).json({ error: "Valid partner id, docKey, and status are required." });
        return;
      }
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      const cleanReason = nextStatus === "rejected" ? String(body.rejectReason || "Rejected by Admin").trim() : "";
      const existingDoc = db.prepare("SELECT storagePath, firebaseLinked FROM partner_documents WHERE partnerId = ? AND docKey = ?").get(id, docKey);
      const resolvedStoragePath = String(
        body.storagePath || existingDoc?.storagePath || `partners/${id}/drive/${docKey}.jpg`
      );
      const resolvedFirebaseLinked = String(body.downloadUrl || "").startsWith("https://") || Boolean(existingDoc?.firebaseLinked) ? 1 : 0;
      db.prepare(`
        INSERT INTO partner_documents (
          partnerId, docKey, documentName, label, serviceId,
          storagePath, downloadUrl, firebaseLinked, status,
          rejectReason, reviewedAtIso, updatedAtIso
        ) VALUES (?, ?, ?, ?, 'drive', ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(partnerId, docKey) DO UPDATE SET
          status = excluded.status,
          rejectReason = excluded.rejectReason,
          reviewedAtIso = excluded.reviewedAtIso,
          downloadUrl = COALESCE(NULLIF(excluded.downloadUrl, ''), partner_documents.downloadUrl),
          storagePath = COALESCE(NULLIF(excluded.storagePath, ''), partner_documents.storagePath),
          firebaseLinked = CASE WHEN excluded.firebaseLinked = 1 THEN 1 ELSE partner_documents.firebaseLinked END,
          updatedAtIso = excluded.updatedAtIso
      `).run(
        id,
        docKey,
        `${docKey}.jpg`,
        docKey,
        resolvedStoragePath,
        String(body.downloadUrl || ""),
        resolvedFirebaseLinked,
        nextStatus,
        cleanReason || null,
        nowIso,
        nowIso
      );
      const regRow = db.prepare("SELECT recordJson FROM partner_registrations WHERE id = ?").get(id);
      if (regRow?.recordJson) {
        try {
          const parsed = JSON.parse(regRow.recordJson);
          const prevRp = parsed.registrationProfile || {};
          const prevStatuses = prevRp.documentStatuses || {};
          const nextStatuses = {
            ...prevStatuses,
            [docKey]: {
              ...prevStatuses[docKey] || {},
              status: nextStatus,
              ...cleanReason ? { rejectReason: cleanReason } : { rejectReason: "" },
              reviewedAt: nowIso,
              ...body.downloadUrl ? { downloadUrl: body.downloadUrl } : {},
              ...body.storagePath ? { storagePath: body.storagePath } : {}
            }
          };
          const updatedRecord = {
            ...parsed,
            registrationProfile: {
              ...prevRp,
              documentStatuses: nextStatuses
            },
            updatedAt: nowIso
          };
          db.prepare("UPDATE partner_registrations SET recordJson = ?, updatedAtIso = ? WHERE id = ?").run(JSON.stringify(updatedRecord), nowIso, id);
          broadcastServerEvent("partner:approval-updated", { partner: updatedRecord });
        } catch {
        }
      }
      res.json({ ok: true, partnerId: id, docKey, status: nextStatus, rejectReason: cleanReason });
    } catch {
      res.status(500).json({ error: "Could not update document verification status." });
    }
  });
  app.post("/api/chats/:orderId", (req, res) => {
    const { orderId } = req.params;
    const { senderRole, senderName, msgType, text, mediaData, durationSec, lat, lng, address } = req.body;
    const msg = {
      id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      orderId,
      senderRole,
      senderName,
      msgType: msgType || "text",
      text,
      mediaData: mediaData || null,
      durationSec: durationSec || null,
      lat: lat ?? null,
      lng: lng ?? null,
      address: address || null,
      time: (/* @__PURE__ */ new Date()).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    db.prepare(`
      INSERT INTO chats (id, orderId, senderRole, senderName, msgType, text, mediaData, durationSec, lat, lng, address, time, createdAt)
      VALUES (@id, @orderId, @senderRole, @senderName, @msgType, @text, @mediaData, @durationSec, @lat, @lng, @address, @time, @createdAt)
    `).run(msg);
    res.json({ ok: true, message: msg });
  });
  function sanitizeGroupRiderNameServer(rawName) {
    const clean = String(rawName || "").trim();
    if (!clean || /^offering to /i.test(clean) || /^waiting for /i.test(clean) || /^no rider/i.test(clean) || /^searching/i.test(clean)) {
      return "";
    }
    return clean;
  }
  function upsertOrderGroupChatRoomServer(patch) {
    const orderId = String(patch.orderId || "").trim();
    if (!orderId) return null;
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const existing = db.prepare("SELECT * FROM order_group_chats WHERE orderId = ?").get(orderId);
    const cleanRiderName = sanitizeGroupRiderNameServer(patch.riderName);
    const existingRiderName = sanitizeGroupRiderNameServer(existing?.riderName);
    const nextRiderId = String(patch.riderId || "").trim() || String(existing?.riderId || "");
    const nextRiderName = cleanRiderName || existingRiderName;
    const nextRiderMobile = String(patch.riderMobile || "").trim() || String(existing?.riderMobile || "");
    const nextPartnerId = String(patch.partnerId || "").trim() || String(existing?.partnerId || "");
    const rawPartnerName = String(patch.partnerName || "").trim();
    const nextPartnerName = rawPartnerName && !/^searching/i.test(rawPartnerName) ? rawPartnerName : String(existing?.partnerName || rawPartnerName || "Partner Store");
    const room = {
      orderId,
      serviceId: String(patch.serviceId || existing?.serviceId || "eats"),
      customerName: String(patch.customerName || existing?.customerName || "Customer"),
      customerPhone: String(patch.customerPhone || existing?.customerPhone || ""),
      customerPhoto: String(patch.customerPhoto || existing?.customerPhoto || ""),
      partnerId: nextPartnerId,
      partnerName: nextPartnerName,
      riderId: nextRiderId,
      riderName: nextRiderName,
      riderMobile: nextRiderMobile,
      orderSummary: String(patch.orderSummary || existing?.orderSummary || `Order #${orderId}`),
      orderStatus: String(patch.orderStatus || existing?.orderStatus || "Order Placed"),
      countryCode: normalizeCountryIso(String(patch.countryCode || existing?.countryCode || "AE")),
      createdAtIso: String(patch.createdAtIso || existing?.createdAtIso || nowIso),
      updatedAtIso: nowIso
    };
    db.prepare(`
      INSERT INTO order_group_chats (
        orderId, serviceId, customerName, customerPhone, customerPhoto,
        partnerId, partnerName, riderId, riderName, riderMobile,
        orderSummary, orderStatus, countryCode, createdAtIso, updatedAtIso
      ) VALUES (
        @orderId, @serviceId, @customerName, @customerPhone, @customerPhoto,
        @partnerId, @partnerName, @riderId, @riderName, @riderMobile,
        @orderSummary, @orderStatus, @countryCode, @createdAtIso, @updatedAtIso
      )
      ON CONFLICT(orderId) DO UPDATE SET
        serviceId = excluded.serviceId,
        customerName = excluded.customerName,
        customerPhone = excluded.customerPhone,
        customerPhoto = excluded.customerPhoto,
        partnerId = excluded.partnerId,
        partnerName = excluded.partnerName,
        riderId = excluded.riderId,
        riderName = excluded.riderName,
        riderMobile = excluded.riderMobile,
        orderSummary = excluded.orderSummary,
        orderStatus = excluded.orderStatus,
        countryCode = excluded.countryCode,
        updatedAtIso = excluded.updatedAtIso
    `).run(room);
    broadcastServerEvent("order-group-chat:room", { room });
    return room;
  }
  function hydrateMissingGroupChatRoomsFromOrdersServer() {
    try {
      const svcRows = db.prepare("SELECT id, serviceId, partnerId, partnerName, customerName, countryCode, bookingStatus, recordJson, createdAtIso FROM service_orders ORDER BY updatedAtIso DESC LIMIT 200").all();
      const dispatchById = /* @__PURE__ */ new Map();
      const dRows = db.prepare("SELECT id, recordJson FROM delivery_dispatch_orders ORDER BY updatedAtIso DESC LIMIT 200").all();
      for (const dr of dRows) {
        try {
          dispatchById.set(dr.id, JSON.parse(dr.recordJson));
        } catch {
        }
      }
      const existingIds = new Set(
        db.prepare("SELECT orderId FROM order_group_chats").all().map((r) => r.orderId)
      );
      for (const sr of svcRows) {
        if (existingIds.has(sr.id)) continue;
        let parsed = {};
        try {
          parsed = JSON.parse(sr.recordJson);
        } catch {
          parsed = {};
        }
        const disp = dispatchById.get(sr.id);
        const riderId = String(parsed.assignedRiderId || disp?.assignedRiderId || "").trim();
        const riderName = sanitizeGroupRiderNameServer(parsed.assignedRiderName || disp?.assignedRiderName);
        const riderMobile = String(parsed.assignedRiderMobile || disp?.assignedRiderMobile || "").trim();
        db.prepare(`
          INSERT OR IGNORE INTO order_group_chats (
            orderId, serviceId, customerName, customerPhone, customerPhoto,
            partnerId, partnerName, riderId, riderName, riderMobile,
            orderSummary, orderStatus, countryCode, createdAtIso, updatedAtIso
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          sr.id,
          String(sr.serviceId || "eats"),
          String(parsed.customerName || sr.customerName || "Customer"),
          String(parsed.customerPhone || ""),
          String(parsed.customerPhoto || ""),
          String(parsed.partnerId || sr.partnerId || ""),
          String(parsed.partnerName || sr.partnerName || "Partner Store"),
          riderId,
          riderName,
          riderMobile,
          String(parsed.summary || `Order #${sr.id}`),
          String(parsed.flowStageLabel || sr.bookingStatus || "Order Placed"),
          normalizeCountryIso(String(sr.countryCode || "AE")),
          String(sr.createdAtIso || (/* @__PURE__ */ new Date()).toISOString()),
          (/* @__PURE__ */ new Date()).toISOString()
        );
        existingIds.add(sr.id);
      }
    } catch {
    }
  }
  app.get("/api/order-group-chats", (req, res) => {
    try {
      hydrateMissingGroupChatRoomsFromOrdersServer();
      const orderIdFilter = typeof req.query.orderId === "string" ? req.query.orderId.trim() : "";
      const rooms = orderIdFilter ? db.prepare("SELECT * FROM order_group_chats WHERE orderId = ?").all(orderIdFilter) : db.prepare("SELECT * FROM order_group_chats ORDER BY updatedAtIso DESC LIMIT 300").all();
      const msgRows = orderIdFilter ? db.prepare("SELECT * FROM order_group_chat_messages WHERE orderId = ? ORDER BY createdAtIso ASC").all(orderIdFilter) : db.prepare("SELECT * FROM order_group_chat_messages ORDER BY createdAtIso ASC LIMIT 3000").all();
      const messagesByOrderId = {};
      for (const m of msgRows) {
        const oid = String(m.orderId || "");
        if (!oid) continue;
        if (!messagesByOrderId[oid]) messagesByOrderId[oid] = [];
        messagesByOrderId[oid].push(m);
      }
      res.json({ ok: true, rooms, messagesByOrderId });
    } catch {
      res.status(500).json({ error: "Could not load order group chats." });
    }
  });
  app.post("/api/order-group-chats/upsert", (req, res) => {
    try {
      const body = req.body?.room || req.body || {};
      const orderId = String(body.orderId || "").trim();
      if (!orderId) {
        res.status(400).json({ error: "orderId is required." });
        return;
      }
      const room = upsertOrderGroupChatRoomServer({
        orderId,
        serviceId: body.serviceId ? String(body.serviceId) : void 0,
        customerName: body.customerName ? String(body.customerName) : void 0,
        customerPhone: body.customerPhone ? String(body.customerPhone) : void 0,
        customerPhoto: body.customerPhoto ? String(body.customerPhoto) : void 0,
        partnerId: body.partnerId ? String(body.partnerId) : void 0,
        partnerName: body.partnerName ? String(body.partnerName) : void 0,
        riderId: body.riderId ? String(body.riderId) : void 0,
        riderName: body.riderName ? String(body.riderName) : void 0,
        riderMobile: body.riderMobile ? String(body.riderMobile) : void 0,
        orderSummary: body.orderSummary ? String(body.orderSummary) : void 0,
        orderStatus: body.orderStatus ? String(body.orderStatus) : void 0,
        countryCode: body.countryCode ? String(body.countryCode) : void 0,
        createdAtIso: body.createdAtIso ? String(body.createdAtIso) : void 0
      });
      res.json({ ok: true, room });
    } catch {
      res.status(500).json({ error: "Could not upsert order group chat room." });
    }
  });
  app.post("/api/order-group-chats/:orderId/messages", (req, res) => {
    try {
      const orderId = String(req.params.orderId || "").trim();
      if (!orderId) {
        res.status(400).json({ error: "orderId is required." });
        return;
      }
      const body = req.body || {};
      const existingRoom = db.prepare("SELECT orderId FROM order_group_chats WHERE orderId = ?").get(orderId);
      if (!existingRoom) {
        const rm = body.roomMeta || {};
        upsertOrderGroupChatRoomServer({
          orderId,
          serviceId: rm.serviceId ? String(rm.serviceId) : "eats",
          customerName: rm.customerName ? String(rm.customerName) : "Customer",
          customerPhone: rm.customerPhone ? String(rm.customerPhone) : void 0,
          partnerId: rm.partnerId ? String(rm.partnerId) : void 0,
          partnerName: rm.partnerName ? String(rm.partnerName) : void 0,
          riderId: rm.riderId ? String(rm.riderId) : void 0,
          riderName: rm.riderName ? String(rm.riderName) : void 0,
          riderMobile: rm.riderMobile ? String(rm.riderMobile) : void 0,
          orderSummary: rm.orderSummary ? String(rm.orderSummary) : void 0,
          orderStatus: rm.orderStatus ? String(rm.orderStatus) : void 0,
          countryCode: rm.countryCode ? String(rm.countryCode) : void 0
        });
      }
      const nowIso = body.createdAtIso || (/* @__PURE__ */ new Date()).toISOString();
      const msg = {
        id: body.id && String(body.id).trim() ? String(body.id).trim() : `ogm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        orderId,
        senderRole: body.senderRole === "partner" || body.senderRole === "delivery" || body.senderRole === "admin" ? body.senderRole : "customer",
        senderId: body.senderId ? String(body.senderId) : "",
        senderName: String(body.senderName || "Participant").trim() || "Participant",
        msgType: body.msgType === "image" || body.msgType === "voice" || body.msgType === "location" ? body.msgType : "text",
        text: String(body.text || "").trim() || "Message",
        mediaData: body.mediaData ? String(body.mediaData) : null,
        durationSec: typeof body.durationSec === "number" && Number.isFinite(body.durationSec) ? Math.max(1, Math.round(body.durationSec)) : null,
        lat: typeof body.lat === "number" && Number.isFinite(body.lat) ? body.lat : null,
        lng: typeof body.lng === "number" && Number.isFinite(body.lng) ? body.lng : null,
        address: body.address ? String(body.address) : null,
        time: body.time || new Date(nowIso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        createdAtIso: nowIso
      };
      db.prepare(`
        INSERT OR IGNORE INTO order_group_chat_messages (
          id, orderId, senderRole, senderId, senderName, msgType, text,
          mediaData, durationSec, lat, lng, address, time, createdAtIso
        ) VALUES (
          @id, @orderId, @senderRole, @senderId, @senderName, @msgType, @text,
          @mediaData, @durationSec, @lat, @lng, @address, @time, @createdAtIso
        )
      `).run(msg);
      db.prepare("UPDATE order_group_chats SET updatedAtIso = ? WHERE orderId = ?").run(nowIso, orderId);
      const updatedRoom = db.prepare("SELECT * FROM order_group_chats WHERE orderId = ?").get(orderId);
      broadcastServerEvent("order-group-chat:message", { orderId, message: msg, room: updatedRoom });
      res.json({ ok: true, message: msg, room: updatedRoom });
    } catch {
      res.status(500).json({ error: "Could not send group chat message." });
    }
  });
  app.post("/api/wallet/withdraw", (req, res) => {
    const { userId, roleScope, amountAed, bank, iban, fromBonus } = req.body;
    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
    if (!user) {
      res.status(404).json({ error: "User not found" });
      return;
    }
    const amt = Number(amountAed);
    if (!amt || amt < 10) {
      res.status(400).json({ error: "Minimum withdraw amount is 10 AED" });
      return;
    }
    let nextWallet = Number(user.walletBalance || 0);
    let nextBonus = Number(user.bonusBalance || 0);
    let nextCompanyDue = roleScope === "driver" ? Math.max(0, Number(user.companyDue || 0)) : 0;
    let settledCompanyCut = 0;
    if (!fromBonus && roleScope === "driver" && nextCompanyDue > 0 && nextWallet > 0) {
      settledCompanyCut = Number(Math.min(nextCompanyDue, nextWallet).toFixed(2));
      nextWallet = Number(Math.max(0, nextWallet - settledCompanyCut).toFixed(2));
      nextCompanyDue = Number(Math.max(0, nextCompanyDue - settledCompanyCut).toFixed(2));
    }
    const totalAvail = fromBonus ? nextBonus : Math.max(0, Number((nextWallet + nextBonus - nextCompanyDue).toFixed(2)));
    if (amt > totalAvail) {
      res.status(400).json({
        error: nextCompanyDue > 0 ? `Pending Company Balance (${nextCompanyDue.toFixed(2)} AED) deducted \u2014 net available is ${totalAvail.toFixed(2)} AED.` : `Insufficient balance (${totalAvail.toFixed(2)} AED available).`
      });
      return;
    }
    if (fromBonus) {
      nextBonus = Math.max(0, nextBonus - amt);
    } else {
      if (nextWallet >= amt) {
        nextWallet -= amt;
      } else {
        const rem = amt - nextWallet;
        nextWallet = 0;
        nextBonus = Math.max(0, nextBonus - rem);
      }
    }
    db.prepare(
      "UPDATE users SET walletBalance = ?, bonusBalance = ?, companyDue = ?, totalCompanyDeducted = COALESCE(totalCompanyDeducted, 0) + ? WHERE id = ?"
    ).run(nextWallet, nextBonus, nextCompanyDue, settledCompanyCut, userId);
    if (settledCompanyCut > 0) {
      db.prepare(`
        INSERT INTO wallet_transactions (id, userId, roleScope, txType, title, subtitle, amountAed, amountText, status, bank, iban, orderId, iconName, isPositive, createdAt)
        VALUES (?, ?, 'driver', 'Cash Payment', 'Company Balance Auto-Cut on Withdraw', 'Automatically adjusted before payout', ?, ?, 'Auto Deducted', 'Company Balance', 'HQ', NULL, 'verified', 0, ?)
      `).run(
        `tx_wdcut_${Date.now()}`,
        userId,
        settledCompanyCut,
        `- ${settledCompanyCut.toFixed(2)} AED`,
        (/* @__PURE__ */ new Date()).toISOString()
      );
    }
    const isMobilePayout = /apple|paytm|upi|jazzcash|easypaisa|bkash|nagad|gcash|maya|stc|urpay|e&|vodafone|instapay|monzo|zelle|venmo|mobile/i.test(
      bank
    );
    const status = roleScope === "customer" ? "Pending" : bank.toLowerCase().includes("apple") ? "Instant Paid" : "Pending";
    const tx = {
      id: `tx_wd_${Date.now()}`,
      userId,
      roleScope,
      txType: "Withdraw",
      title: `${fromBonus ? "Bonus Withdraw" : isMobilePayout ? "Mobile Account Withdraw" : "Bank Withdraw"} \xB7 ${bank}`,
      subtitle: `${iban} \xB7 ${(/* @__PURE__ */ new Date()).toLocaleDateString("en-GB")}`,
      amountAed: amt,
      amountText: `- ${amt.toFixed(2)} AED`,
      status,
      bank,
      iban,
      orderId: null,
      iconName: isMobilePayout ? "smartphone" : "account_balance",
      isPositive: 0,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    db.prepare(`
      INSERT INTO wallet_transactions (id, userId, roleScope, txType, title, subtitle, amountAed, amountText, status, bank, iban, orderId, iconName, isPositive, createdAt)
      VALUES (@id, @userId, @roleScope, @txType, @title, @subtitle, @amountAed, @amountText, @status, @bank, @iban, @orderId, @iconName, @isPositive, @createdAt)
    `).run(tx);
    broadcastServerEvent("partner-withdrawal:created", { source: "wallet", tx });
    res.json({ ok: true, tx, walletBalance: nextWallet, bonusBalance: nextBonus });
  });
  app.post("/api/wallet/mobile-send", (req, res) => {
    const { senderId, roleScope, provider, recipientMobile, recipientName, amountAed, note, countryCode, toCountryCode } = req.body;
    const sender = db.prepare("SELECT * FROM users WHERE id = ?").get(senderId);
    if (!sender) {
      res.status(404).json({ error: "Sender account not found" });
      return;
    }
    const cleanProvider = String(provider || "").trim() || "Mobile Account";
    const cleanRecipientMobile = String(recipientMobile || "").trim();
    if (!cleanRecipientMobile || cleanRecipientMobile.length < 4) {
      res.status(400).json({ error: "Please enter a valid recipient Mobile Number or UPI ID." });
      return;
    }
    const amt = Number(amountAed);
    if (!Number.isFinite(amt) || amt < 1) {
      res.status(400).json({ error: "Minimum Mobile Account send amount is 1 AED." });
      return;
    }
    let nextWallet = Number(sender.walletBalance || 0);
    let nextBonus = Number(sender.bonusBalance || 0);
    let nextCompanyDue = roleScope === "driver" ? Math.max(0, Number(sender.companyDue || 0)) : 0;
    let settledCompanyCut = 0;
    if (roleScope === "driver" && nextCompanyDue > 0 && nextWallet > 0) {
      settledCompanyCut = Number(Math.min(nextCompanyDue, nextWallet).toFixed(2));
      nextWallet = Number(Math.max(0, nextWallet - settledCompanyCut).toFixed(2));
      nextCompanyDue = Number(Math.max(0, nextCompanyDue - settledCompanyCut).toFixed(2));
    }
    const totalAvail = Math.max(0, Number((nextWallet + nextBonus - nextCompanyDue).toFixed(2)));
    if (amt > totalAvail) {
      res.status(400).json({
        error: nextCompanyDue > 0 ? `Pending Company Balance (${nextCompanyDue.toFixed(2)} AED) deducted \u2014 net available is ${totalAvail.toFixed(2)} AED.` : `Insufficient balance (${totalAvail.toFixed(2)} AED available).`
      });
      return;
    }
    if (nextWallet >= amt) {
      nextWallet -= amt;
    } else {
      const rem = amt - nextWallet;
      nextWallet = 0;
      nextBonus = Math.max(0, nextBonus - rem);
    }
    db.prepare(
      "UPDATE users SET walletBalance = ?, bonusBalance = ?, companyDue = ?, totalCompanyDeducted = COALESCE(totalCompanyDeducted, 0) + ? WHERE id = ?"
    ).run(nextWallet, nextBonus, nextCompanyDue, settledCompanyCut, senderId);
    const allUsers = db.prepare("SELECT * FROM users").all();
    const matchedRecipient = allUsers.find(
      (u) => String(u.id) !== senderId && phoneNumbersMatch(cleanRecipientMobile, String(u.phone || ""))
    );
    const resolvedFromCountry = detectCountryFromPhone(
      String(sender.phone || ""),
      countryCode || String(sender.countryCode || "ae")
    );
    const resolvedToCountry = detectCountryFromPhone(
      cleanRecipientMobile,
      toCountryCode || (matchedRecipient ? String(matchedRecipient.countryCode || "ae") : resolvedFromCountry.countryCode)
    );
    const displayRecipient = (recipientName || "").trim() || (matchedRecipient ? String(matchedRecipient.name) : cleanRecipientMobile);
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const tx = {
      id: `tx_mob_${Date.now()}`,
      userId: senderId,
      roleScope: roleScope || (String(sender.role) === "driver" ? "driver" : "customer"),
      txType: "Mobile Transfer",
      title: `Mobile Account Send \xB7 ${cleanProvider} \u279C ${displayRecipient}`,
      subtitle: `${resolvedFromCountry.flag} ${resolvedFromCountry.name} \u279C ${resolvedToCountry.flag} ${resolvedToCountry.name} \xB7 ${cleanRecipientMobile}${note?.trim() ? ` \xB7 ${note.trim()}` : ""}`,
      amountAed: amt,
      amountText: `- ${amt.toFixed(2)} AED`,
      status: "Instant Paid",
      bank: cleanProvider,
      iban: cleanRecipientMobile,
      orderId: null,
      iconName: "smartphone",
      isPositive: 0,
      fromCountryCode: resolvedFromCountry.countryCode,
      toCountryCode: resolvedToCountry.countryCode,
      createdAt: nowIso
    };
    db.prepare(`
      INSERT INTO wallet_transactions (id, userId, roleScope, txType, title, subtitle, amountAed, amountText, status, bank, iban, orderId, iconName, isPositive, fromCountryCode, toCountryCode, createdAt)
      VALUES (@id, @userId, @roleScope, @txType, @title, @subtitle, @amountAed, @amountText, @status, @bank, @iban, @orderId, @iconName, @isPositive, @fromCountryCode, @toCountryCode, @createdAt)
    `).run(tx);
    if (matchedRecipient && String(matchedRecipient.id) !== String(senderId)) {
      db.prepare("UPDATE users SET walletBalance = walletBalance + ? WHERE id = ?").run(
        amt,
        String(matchedRecipient.id)
      );
      db.prepare(`
        INSERT INTO wallet_transactions (id, userId, roleScope, txType, title, subtitle, amountAed, amountText, status, bank, iban, orderId, iconName, isPositive, fromCountryCode, toCountryCode, createdAt)
        VALUES (?, ?, ?, 'Mobile Transfer', ?, ?, ?, ?, 'Instant Paid', ?, ?, NULL, 'smartphone', 1, ?, ?, ?)
      `).run(
        `tx_mob_in_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        String(matchedRecipient.id),
        String(matchedRecipient.role) === "driver" ? "driver" : "customer",
        `Mobile Account Received \xB7 ${cleanProvider} from ${String(sender.name || "Customer")}`,
        `${resolvedFromCountry.flag} ${resolvedFromCountry.name} \u279C ${resolvedToCountry.flag} ${resolvedToCountry.name} \xB7 ${String(sender.phone || cleanRecipientMobile)}${note?.trim() ? ` \xB7 ${note.trim()}` : ""}`,
        amt,
        `+ ${amt.toFixed(2)} AED`,
        cleanProvider,
        cleanRecipientMobile,
        resolvedFromCountry.countryCode,
        resolvedToCountry.countryCode,
        nowIso
      );
    }
    broadcastServerEvent("partner-withdrawal:created", { source: "mobile-send", tx });
    res.json({ ok: true, tx, walletBalance: nextWallet, bonusBalance: nextBonus });
  });
  app.post("/api/wallet/mark-cash-deposited", (req, res) => {
    const { userId } = req.body;
    const drv = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
    if (!drv) {
      res.status(404).json({ error: "Driver not found" });
      return;
    }
    const amt = Math.max(Number(drv.cashInHand || 0), Number(drv.companyDue || 0));
    db.prepare("UPDATE users SET cashInHand = 0, companyDue = 0 WHERE id = ?").run(userId);
    if (amt > 0) {
      db.prepare(`
        INSERT INTO wallet_transactions (id, userId, roleScope, txType, title, subtitle, amountAed, amountText, status, bank, iban, orderId, iconName, isPositive, createdAt)
        VALUES (?, ?, 'driver', 'Cash Payment', 'Cash Deposited to Company', 'Settled to SMART DRIVE HQ', ?, ?, 'Paid', 'Company Deposit', 'HQ', NULL, 'verified', 0, ?)
      `).run(`tx_dep_${Date.now()}`, userId, amt, `- ${amt.toFixed(2)} AED`, (/* @__PURE__ */ new Date()).toISOString());
    }
    res.json({ ok: true, deposited: amt });
  });
  app.post("/api/cards", (req, res) => {
    const card = req.body;
    if (card.isDefault) {
      db.prepare("UPDATE saved_cards SET isDefault = 0").run();
    }
    db.prepare(`
      INSERT INTO saved_cards (id, bank, type, network, last4, cardHolder, exp, isDefault, logoBg, logoText, accountNumber, countryCode, ownerUserId, ownerRole)
      VALUES (@id, @bank, @type, @network, @last4, @cardHolder, @exp, @isDefault, @logoBg, @logoText, @accountNumber, @countryCode, @ownerUserId, @ownerRole)
    `).run({
      id: card.id,
      bank: card.bank,
      type: card.type,
      network: card.network,
      last4: card.last4,
      cardHolder: card.cardHolder,
      exp: card.exp,
      isDefault: card.isDefault ? 1 : 0,
      logoBg: card.logoBg,
      logoText: card.logoText,
      accountNumber: card.accountNumber || null,
      countryCode: card.countryCode || null,
      ownerUserId: card.ownerUserId || null,
      ownerRole: card.ownerRole || null
    });
    res.json({ ok: true });
  });
  app.patch("/api/cards/:id", (req, res) => {
    const { id } = req.params;
    const patch = req.body;
    const existing = db.prepare("SELECT * FROM saved_cards WHERE id = ?").get(id);
    if (!existing) {
      res.status(404).json({ error: "Account not found" });
      return;
    }
    if (patch.isDefault) {
      if (existing.ownerUserId) {
        db.prepare("UPDATE saved_cards SET isDefault = 0 WHERE ownerUserId = ?").run(existing.ownerUserId);
      } else {
        db.prepare("UPDATE saved_cards SET isDefault = 0").run();
      }
    }
    db.prepare(`
      UPDATE saved_cards SET
        bank = COALESCE(?, bank),
        type = COALESCE(?, type),
        network = COALESCE(?, network),
        last4 = COALESCE(?, last4),
        cardHolder = COALESCE(?, cardHolder),
        exp = COALESCE(?, exp),
        isDefault = COALESCE(?, isDefault),
        logoBg = COALESCE(?, logoBg),
        logoText = COALESCE(?, logoText),
        accountNumber = COALESCE(?, accountNumber),
        countryCode = COALESCE(?, countryCode)
      WHERE id = ?
    `).run(
      typeof patch.bank === "string" && patch.bank.trim() ? patch.bank.trim() : null,
      typeof patch.type === "string" && patch.type.trim() ? patch.type.trim() : null,
      typeof patch.network === "string" && patch.network.trim() ? patch.network.trim() : null,
      typeof patch.last4 === "string" && patch.last4.trim() ? patch.last4.trim() : null,
      typeof patch.cardHolder === "string" && patch.cardHolder.trim() ? patch.cardHolder.trim() : null,
      typeof patch.exp === "string" && patch.exp.trim() ? patch.exp.trim() : null,
      typeof patch.isDefault === "boolean" ? patch.isDefault ? 1 : 0 : null,
      typeof patch.logoBg === "string" && patch.logoBg.trim() ? patch.logoBg.trim() : null,
      typeof patch.logoText === "string" && patch.logoText.trim() ? patch.logoText.trim() : null,
      typeof patch.accountNumber === "string" && patch.accountNumber.trim() ? patch.accountNumber.trim() : null,
      typeof patch.countryCode === "string" && patch.countryCode.trim() ? patch.countryCode.trim() : null,
      id
    );
    const updated = db.prepare("SELECT * FROM saved_cards WHERE id = ?").get(id);
    res.json({ ok: true, card: { ...updated, isDefault: Boolean(updated.isDefault) } });
  });
  app.patch("/api/cards/:id/default", (req, res) => {
    const existing = db.prepare("SELECT * FROM saved_cards WHERE id = ?").get(req.params.id);
    if (existing?.ownerUserId) {
      db.prepare("UPDATE saved_cards SET isDefault = 0 WHERE ownerUserId = ?").run(existing.ownerUserId);
    } else {
      db.prepare("UPDATE saved_cards SET isDefault = 0").run();
    }
    db.prepare("UPDATE saved_cards SET isDefault = 1 WHERE id = ?").run(req.params.id);
    res.json({ ok: true });
  });
  app.delete("/api/cards/:id", (req, res) => {
    db.prepare("DELETE FROM saved_cards WHERE id = ?").run(req.params.id);
    res.json({ ok: true });
  });
  function canonicalPhoneTail(phone) {
    let d = (phone || "").replace(/\D/g, "");
    if (d.startsWith("00")) d = d.slice(2);
    if (d.startsWith("0") && d.length >= 10) d = d.slice(1);
    return d;
  }
  function phoneNumbersMatch(inputMobile, storedMobile) {
    const a = canonicalPhoneTail(inputMobile);
    const b = canonicalPhoneTail(storedMobile);
    if (a.length < 7 || b.length < 7) return false;
    if (a === b) return true;
    if (a.length >= 9 && b.length >= 9) {
      return a.slice(-9) === b.slice(-9);
    }
    return a.slice(-7) === b.slice(-7);
  }
  function isSuperAdminMobile(inputMobile, storedSuperAdminMobile) {
    return phoneNumbersMatch(inputMobile, storedSuperAdminMobile) || phoneNumbersMatch(inputMobile, SUPER_ADMIN_DEFAULT_MOBILE);
  }
  app.post("/api/admin/login", (req, res) => {
    const { mobile, pin } = req.body;
    const cleanPin = (pin || "").trim();
    const cleanMobile = (mobile || "").trim();
    if (!cleanMobile || cleanMobile.replace(/\D/g, "").length < 7) {
      res.status(400).json({ error: "Please enter a valid Admin or Manager Mobile Number." });
      return;
    }
    if (!/^\d{4,8}$/.test(cleanPin)) {
      res.status(400).json({ error: "PIN must be 4 to 8 numeric digits." });
      return;
    }
    const settings = getSettings();
    const ma = settings.masterAdmin;
    const nowLabel = `${(/* @__PURE__ */ new Date()).toLocaleDateString("en-GB")} \xB7 ${(/* @__PURE__ */ new Date()).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit"
    })}`;
    if (isSuperAdminMobile(cleanMobile, String(ma.mobile))) {
      if (!phoneNumbersMatch(String(ma.mobile), SUPER_ADMIN_DEFAULT_MOBILE) && phoneNumbersMatch(cleanMobile, SUPER_ADMIN_DEFAULT_MOBILE)) {
        ma.mobile = SUPER_ADMIN_DEFAULT_MOBILE;
      }
      if (!String(ma.pin || "").trim()) {
        ma.pin = SUPER_ADMIN_DEFAULT_PIN;
      }
      if (cleanPin === String(ma.pin).trim()) {
        ma.failedFaceAttempts = 0;
        ma.faceLockoutUntil = 0;
        ma.lastLogin = nowLabel;
        saveSettings(settings);
        res.json({
          ok: true,
          adminSession: {
            type: "super_admin",
            name: ma.name,
            mobile: ma.mobile,
            permissions: {
              orders: true,
              payments: true,
              drivers: true,
              customers: true,
              chat: true
            }
          },
          ...sanitizeSettingsForClient(settings, req)
        });
        return;
      }
      res.status(401).json({
        error: "Incorrect Super Admin PIN. Please check your PIN or tap Forgot PIN (OTP)."
      });
      return;
    }
    const managers = Array.isArray(settings.managers) ? settings.managers : [];
    const matchedMgr = managers.find((m) => phoneNumbersMatch(cleanMobile, String(m.mobile)));
    if (matchedMgr) {
      if (!matchedMgr.active) {
        res.status(403).json({
          error: "Manager account is currently disabled by Super Admin."
        });
        return;
      }
      if (cleanPin === String(matchedMgr.pin)) {
        matchedMgr.lastLogin = nowLabel;
        saveSettings(settings);
        res.json({
          ok: true,
          adminSession: {
            type: "manager",
            managerId: matchedMgr.id,
            name: matchedMgr.name,
            mobile: matchedMgr.mobile,
            permissions: normalizeManagerPermissions(matchedMgr.permissions)
          },
          ...sanitizeSettingsForClient(settings, req)
        });
        return;
      }
      res.status(401).json({
        error: "Incorrect Manager PIN. Please check your PIN or contact Super Admin."
      });
      return;
    }
    res.status(401).json({
      error: "Mobile number not matched to Super Admin or any Manager account."
    });
  });
  app.post("/api/admin/forgot-pin/send-otp", (req, res) => {
    const { mobile } = req.body;
    const settings = getSettings();
    const ma = settings.masterAdmin;
    const targetMobile = (mobile || "").trim() || String(ma.mobile || SUPER_ADMIN_DEFAULT_MOBILE);
    if (!isSuperAdminMobile(targetMobile, String(ma.mobile))) {
      res.status(404).json({
        error: "Mobile number does not match the registered Super Admin mobile."
      });
      return;
    }
    res.json({
      ok: true,
      mode: "live",
      channel: "firebase_sms",
      mobile: ma.mobile,
      faceLockEnabled: false,
      faceRegistered: Boolean(ma.faceRegistered && Array.isArray(ma.faceDescriptor)),
      message: "Verified Admin mobile. Complete Firebase Phone Auth SMS OTP."
    });
  });
  app.post("/api/admin/forgot-pin/verify-otp", async (req, res) => {
    const { mobile, firebaseIdToken } = req.body;
    const settings = getSettings();
    const ma = settings.masterAdmin;
    if (!mobile || !isSuperAdminMobile(mobile, String(ma.mobile))) {
      res.status(404).json({ error: "Mobile number does not match Super Admin mobile." });
      return;
    }
    if (!firebaseIdToken) {
      res.status(401).json({ error: "Firebase Phone OTP verification token is required." });
      return;
    }
    const fbCheck = await verifyFirebaseIdTokenOnServer(firebaseIdToken, String(ma.mobile), settings);
    if (!fbCheck.ok) {
      res.status(401).json({ error: fbCheck.error || "Firebase Phone OTP verification failed." });
      return;
    }
    const resetToken = crypto.randomBytes(24).toString("hex");
    db.prepare("DELETE FROM admin_reset_sessions WHERE expiresAt < ?").run(Date.now());
    db.prepare(
      "INSERT INTO admin_reset_sessions (token, mobile, otpVerified, faceVerified, expiresAt) VALUES (?, ?, 1, 1, ?)"
    ).run(resetToken, String(ma.mobile), Date.now() + 10 * 60 * 1e3);
    res.json({
      ok: true,
      resetToken,
      faceLockEnabled: false,
      faceVerified: true
    });
  });
  app.post("/api/admin/forgot-pin/verify-face", (req, res) => {
    const { mobile, resetToken, descriptor, livenessOk, enrollFirstTime } = req.body;
    const settings = getSettings();
    const ma = settings.masterAdmin;
    if (!mobile || !isSuperAdminMobile(mobile, String(ma.mobile))) {
      res.status(404).json({ error: "Mobile number does not match Super Admin mobile." });
      return;
    }
    if (!resetToken) {
      res.status(400).json({ error: "OTP verification session missing. Please verify OTP first." });
      return;
    }
    const session = db.prepare("SELECT * FROM admin_reset_sessions WHERE token = ?").get(resetToken);
    if (!session || session.expiresAt < Date.now() || session.otpVerified !== 1) {
      res.status(401).json({ error: "OTP session expired. Please request and verify OTP again." });
      return;
    }
    if (ma.faceLockEnabled === false) {
      db.prepare("UPDATE admin_reset_sessions SET faceVerified = 1 WHERE token = ?").run(resetToken);
      res.json({ ok: true, matched: true, faceVerified: true });
      return;
    }
    if (!Array.isArray(descriptor) || descriptor.length < 16) {
      res.status(400).json({ ok: false, error: "Valid live face scan is required." });
      return;
    }
    if (livenessOk === false) {
      res.status(403).json({
        ok: false,
        faceMismatch: true,
        error: "Liveness check failed. Please look directly into the camera and blink naturally."
      });
      return;
    }
    if (!ma.faceRegistered || !Array.isArray(ma.faceDescriptor) || ma.faceDescriptor.length < 16) {
      if (!enrollFirstTime) {
        res.status(403).json({
          ok: false,
          notEnrolled: true,
          error: "Scan your live Admin Face ID to register & unlock PIN reset."
        });
        return;
      }
      ma.faceRegistered = true;
      ma.faceDescriptor = descriptor;
      ma.failedFaceAttempts = 0;
      ma.faceLockoutUntil = 0;
      saveSettings(settings);
      db.prepare("UPDATE admin_reset_sessions SET faceVerified = 1 WHERE token = ?").run(resetToken);
      res.json({ ok: true, matched: true, faceVerified: true, enrolledNow: true });
      return;
    }
    const score = compareFaceDescriptors(descriptor, ma.faceDescriptor);
    if (score < 0.58) {
      res.status(403).json({
        ok: false,
        matched: false,
        faceMismatch: true,
        score: Number(score.toFixed(3)),
        error: "Face Not Match! Admin face verification failed. PIN reset is NOT allowed."
      });
      return;
    }
    db.prepare("UPDATE admin_reset_sessions SET faceVerified = 1 WHERE token = ?").run(resetToken);
    res.json({
      ok: true,
      matched: true,
      faceVerified: true,
      score: Number(score.toFixed(3))
    });
  });
  app.post("/api/admin/forgot-pin/reset", (req, res) => {
    const { mobile, resetToken, newPin } = req.body;
    const settings = getSettings();
    const ma = settings.masterAdmin;
    if (!mobile || !isSuperAdminMobile(mobile, String(ma.mobile))) {
      res.status(404).json({ error: "Mobile number does not match Super Admin mobile." });
      return;
    }
    if (!resetToken) {
      res.status(400).json({ error: "Verification session missing. Verify OTP first." });
      return;
    }
    if (!newPin || !/^\d{4,8}$/.test(newPin.trim())) {
      res.status(400).json({ error: "New Admin PIN must be 4 to 8 numeric digits." });
      return;
    }
    const session = db.prepare("SELECT * FROM admin_reset_sessions WHERE token = ?").get(resetToken);
    if (!session || session.expiresAt < Date.now() || session.otpVerified !== 1) {
      res.status(401).json({ error: "Reset session expired. Please verify OTP again." });
      return;
    }
    ma.pin = newPin.trim();
    ma.failedFaceAttempts = 0;
    ma.faceLockoutUntil = 0;
    saveSettings(settings);
    db.prepare("DELETE FROM admin_reset_sessions WHERE token = ?").run(resetToken);
    res.json({ ok: true });
  });
  app.post("/api/admin/face-register", (req, res) => {
    const { descriptor } = req.body;
    if (!Array.isArray(descriptor) || descriptor.length < 16) {
      res.status(400).json({ error: "Valid facial descriptor required." });
      return;
    }
    const settings = getSettings();
    settings.masterAdmin.faceRegistered = true;
    settings.masterAdmin.faceDescriptor = descriptor;
    settings.masterAdmin.failedFaceAttempts = 0;
    settings.masterAdmin.faceLockoutUntil = 0;
    saveSettings(settings);
    res.json({ ok: true, ...sanitizeSettingsForClient(settings, req) });
  });
  app.patch("/api/admin/face-lock", (req, res) => {
    const { enabled } = req.body;
    if (typeof enabled !== "boolean") {
      res.status(400).json({ error: "enabled boolean is required." });
      return;
    }
    const settings = getSettings();
    settings.masterAdmin.faceLockEnabled = enabled;
    saveSettings(settings);
    res.json({ ok: true, ...sanitizeSettingsForClient(settings, req) });
  });
  app.post("/api/admin/change-pin", (req, res) => {
    const { oldPin, newPin } = req.body;
    const settings = getSettings();
    if ((oldPin || "").trim() !== String(settings.masterAdmin.pin)) {
      res.status(401).json({ error: "Current Admin PIN did not match." });
      return;
    }
    if (!/^\d{4,8}$/.test((newPin || "").trim())) {
      res.status(400).json({ error: "New PIN must be 4 to 8 numeric digits." });
      return;
    }
    settings.masterAdmin.pin = newPin.trim();
    saveSettings(settings);
    res.json({ ok: true });
  });
  app.post("/api/admin/change-mobile/send-otp", (req, res) => {
    const { newMobile } = req.body;
    const cleanMobile = (newMobile || "").trim();
    if (!cleanMobile || cleanMobile.replace(/\D/g, "").length < 7) {
      res.status(400).json({ error: "Enter a valid new mobile number (at least 7 digits)." });
      return;
    }
    const settings = getSettings();
    const existingManagers = Array.isArray(settings.managers) ? settings.managers : [];
    if (existingManagers.some((m) => phoneNumbersMatch(cleanMobile, m.mobile))) {
      res.status(400).json({ error: "This mobile number is already assigned to a Manager account." });
      return;
    }
    res.json({
      ok: true,
      mode: "live",
      channel: "firebase_sms",
      newMobile: cleanMobile,
      message: "Complete Firebase Phone Auth SMS OTP."
    });
  });
  app.post("/api/admin/change-mobile/verify-otp", async (req, res) => {
    const { newMobile, firebaseIdToken } = req.body;
    const cleanMobile = (newMobile || "").trim();
    if (!cleanMobile || cleanMobile.replace(/\D/g, "").length < 7) {
      res.status(400).json({ error: "Enter a valid new mobile number." });
      return;
    }
    if (!firebaseIdToken) {
      res.status(401).json({ error: "Firebase Phone OTP verification token is required." });
      return;
    }
    const settings = getSettings();
    const fbCheck = await verifyFirebaseIdTokenOnServer(firebaseIdToken, cleanMobile, settings);
    if (!fbCheck.ok) {
      res.status(401).json({ error: fbCheck.error || "Firebase Phone OTP verification failed." });
      return;
    }
    const mobileChangeToken = crypto.randomBytes(24).toString("hex");
    db.prepare("DELETE FROM admin_reset_sessions WHERE expiresAt < ?").run(Date.now());
    db.prepare(
      "INSERT INTO admin_reset_sessions (token, mobile, otpVerified, faceVerified, expiresAt) VALUES (?, ?, 1, 1, ?)"
    ).run(mobileChangeToken, cleanMobile, Date.now() + 10 * 60 * 1e3);
    res.json({ ok: true, mobileChangeToken, newMobile: fbCheck.phoneNumber || cleanMobile });
  });
  app.post("/api/admin/change-mobile/save", (req, res) => {
    const { newMobile, mobileChangeToken } = req.body;
    const cleanMobile = (newMobile || "").trim();
    if (!cleanMobile || cleanMobile.replace(/\D/g, "").length < 7) {
      res.status(400).json({ error: "Enter a valid new mobile number." });
      return;
    }
    if (!mobileChangeToken) {
      res.status(400).json({ error: "Verify OTP before saving the new Admin mobile number." });
      return;
    }
    const session = db.prepare("SELECT * FROM admin_reset_sessions WHERE token = ?").get(mobileChangeToken);
    if (!session || session.expiresAt < Date.now() || !session.otpVerified) {
      res.status(401).json({ error: "OTP verification expired. Please verify OTP again." });
      return;
    }
    if (!phoneNumbersMatch(session.mobile, cleanMobile)) {
      res.status(400).json({ error: "Mobile number changed after OTP verification. Please re-verify OTP." });
      return;
    }
    const settings = getSettings();
    const existingManagers = Array.isArray(settings.managers) ? settings.managers : [];
    if (existingManagers.some((m) => phoneNumbersMatch(cleanMobile, m.mobile))) {
      res.status(400).json({ error: "This mobile number is already assigned to a Manager account." });
      return;
    }
    settings.masterAdmin.mobile = cleanMobile;
    settings.masterAdmin.pinFix0588070355Applied = true;
    saveSettings(settings);
    db.prepare("DELETE FROM admin_reset_sessions WHERE token = ?").run(mobileChangeToken);
    res.json({ ok: true, ...sanitizeSettingsForClient(settings, req) });
  });
  app.post("/api/admin/managers", (req, res) => {
    const { name, mobile, pin, permissions } = req.body;
    const cleanName = (name || "").trim();
    const cleanMobile = (mobile || "").trim();
    const cleanPin = (pin || "").trim();
    if (!cleanName) {
      res.status(400).json({ error: "Manager Name is required." });
      return;
    }
    if (!cleanMobile || cleanMobile.replace(/\D/g, "").length < 7) {
      res.status(400).json({ error: "Valid Manager Mobile Number is required." });
      return;
    }
    if (!/^\d{4,8}$/.test(cleanPin)) {
      res.status(400).json({ error: "Manager PIN must be 4 to 8 numeric digits." });
      return;
    }
    const settings = getSettings();
    if (phoneNumbersMatch(cleanMobile, String(settings.masterAdmin.mobile))) {
      res.status(400).json({ error: "Manager mobile cannot be the same as Super Admin mobile." });
      return;
    }
    const existingList = Array.isArray(settings.managers) ? settings.managers : [];
    if (existingList.some((m) => phoneNumbersMatch(cleanMobile, m.mobile))) {
      res.status(400).json({ error: "A Manager with this mobile number already exists." });
      return;
    }
    const mgr = {
      id: `mgr_${Date.now()}`,
      name: cleanName,
      mobile: cleanMobile,
      pin: cleanPin,
      permissions: normalizeManagerPermissions(permissions),
      active: true,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    settings.managers = [mgr, ...existingList];
    saveSettings(settings);
    const { pin: _omit, ...safeMgr } = mgr;
    res.json({ ok: true, manager: safeMgr, ...sanitizeSettingsForClient(settings) });
  });
  app.patch("/api/admin/managers/:id", (req, res) => {
    const { id } = req.params;
    const body = req.body;
    const settings = getSettings();
    const list = Array.isArray(settings.managers) ? settings.managers : [];
    const idx = list.findIndex((m) => m.id === id);
    if (idx === -1) {
      res.status(404).json({ error: "Manager not found." });
      return;
    }
    const current = list[idx];
    if (body.pin && !/^\d{4,8}$/.test(body.pin.trim())) {
      res.status(400).json({ error: "Manager PIN must be 4 to 8 numeric digits." });
      return;
    }
    list[idx] = {
      ...current,
      name: body.name ? body.name.trim() : current.name,
      mobile: body.mobile ? body.mobile.trim() : current.mobile,
      pin: body.pin ? body.pin.trim() : current.pin,
      active: typeof body.active === "boolean" ? body.active : current.active,
      permissions: body.permissions ? normalizeManagerPermissions({ ...current.permissions, ...body.permissions }) : current.permissions
    };
    settings.managers = list;
    saveSettings(settings);
    res.json({ ok: true, ...sanitizeSettingsForClient(settings) });
  });
  app.delete("/api/admin/managers/:id", (req, res) => {
    const { id } = req.params;
    const settings = getSettings();
    const list = Array.isArray(settings.managers) ? settings.managers : [];
    settings.managers = list.filter((m) => m.id !== id);
    saveSettings(settings);
    res.json({ ok: true, ...sanitizeSettingsForClient(settings) });
  });
  const handleApproval = async (req, res) => {
    const body = req.body || {};
    const approvalStatus = body.approvalStatus;
    const rejectionReason = body.rejectionReason ?? body.rejectReason;
    const allowedStatuses = /* @__PURE__ */ new Set(["approved", "rejected", "cancelled", "pending", "blocked"]);
    if (!allowedStatuses.has(String(approvalStatus || ""))) {
      res.status(400).json({ error: "Invalid approvalStatus." });
      return;
    }
    const existing = db.prepare("SELECT * FROM users WHERE id = ?").get(req.params.id);
    if (!existing) {
      res.status(404).json({ error: "User account not found." });
      return;
    }
    const cleanReason = typeof rejectionReason === "string" ? rejectionReason.trim() : "";
    if (approvalStatus === "rejected" && !cleanReason) {
      res.status(400).json({ error: "Rejection reason is required. Do NOT reject without reason." });
      return;
    }
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const settings = getSettings();
    const userRole = String(existing.role) === "driver" ? "driver" : "customer";
    const userName = String(existing.name || "User");
    const userPhone = String(existing.phone || "");
    const appName = (settings.masterConfig?.appName || "SMART DRIVE").toUpperCase();
    const syncPartnerRegRow = (nextStatus, reasonVal) => {
      try {
        const reg = db.prepare("SELECT recordJson FROM partner_registrations WHERE id = ?").get(req.params.id);
        if (!reg) return;
        let parsed = {};
        try {
          parsed = JSON.parse(reg.recordJson || "{}");
        } catch {
          parsed = {};
        }
        const nextRecord = {
          ...parsed,
          id: req.params.id,
          approvalStatus: nextStatus,
          autoVerified: false,
          ...reasonVal ? { rejectReason: reasonVal } : { rejectReason: "" },
          updatedAt: nowIso
        };
        db.prepare(
          "UPDATE partner_registrations SET approvalStatus = ?, autoVerified = 0, rejectReason = ?, recordJson = ?, updatedAtIso = ? WHERE id = ?"
        ).run(nextStatus, reasonVal, JSON.stringify(nextRecord), nowIso, req.params.id);
        broadcastServerEvent("partner:approval-updated", { partner: nextRecord });
      } catch {
      }
    };
    if (approvalStatus === "rejected" || approvalStatus === "cancelled" || approvalStatus === "blocked") {
      const effectiveReason = cleanReason || (approvalStatus === "cancelled" ? "Cancelled by Admin" : approvalStatus === "blocked" ? "Blocked by Admin" : "Rejected by Admin");
      db.prepare(
        "UPDATE users SET approvalStatus = ?, autoVerified = 0, isOnline = 0, rejectionReason = ?, rejectedAt = ? WHERE id = ?"
      ).run(approvalStatus, effectiveReason, nowIso, req.params.id);
      syncPartnerRegRow(approvalStatus, effectiveReason);
      const waText = `${appName} Notice (${userName}): Your ${userRole === "driver" ? "Driver" : "Customer"} application was ${approvalStatus}. Reason: ${effectiveReason}.`;
      const waRes = await sendWhatsAppTextMessage(userPhone, waText, settings);
      const waDigits = normalizeE164Digits(userPhone);
      const whatsappFallbackUrl = waDigits ? `https://wa.me/${waDigits}?text=${encodeURIComponent(waText)}` : "";
      const notifId = `notif_rej_${Date.now()}`;
      db.prepare(`
        INSERT INTO app_notifications (id, userId, role, title, message, kind, whatsappSent, whatsappMessageId, createdAt, readAt)
        VALUES (?, ?, ?, ?, ?, 'rejection', ?, ?, ?, NULL)
      `).run(
        notifId,
        req.params.id,
        userRole,
        approvalStatus === "cancelled" ? "Account Cancelled by Admin" : approvalStatus === "blocked" ? "Account Blocked by Admin" : "Account Rejected by Admin",
        effectiveReason,
        waRes.ok ? 1 : 0,
        waRes.messageId || null,
        nowIso
      );
      const updated2 = db.prepare("SELECT * FROM users WHERE id = ?").get(req.params.id);
      if (userRole === "customer" && updated2) {
        let updatedDocs = {};
        if (updated2.customerDocsJson) {
          try {
            updatedDocs = JSON.parse(String(updated2.customerDocsJson));
          } catch {
            updatedDocs = {};
          }
        }
        broadcastServerEvent("customer:approval-updated", {
          customer: {
            id: String(updated2.id || req.params.id),
            name: String(updated2.name || userName),
            mobile: String(updated2.phone || ""),
            email: updated2.email ? String(updated2.email) : "",
            photoUrl: updated2.photo ? String(updated2.photo) : "",
            city: updated2.city ? String(updated2.city) : "",
            countryCode: String(updated2.countryCode || "AE").toUpperCase(),
            approvalStatus,
            autoVerified: false,
            ...updatedDocs,
            rejectReason: effectiveReason,
            createdAt: String(updated2.createdAt || nowIso)
          }
        });
      }
      res.json({
        ok: true,
        user: updated2 ? { ...updated2, isOnline: Boolean(updated2.isOnline) } : null,
        appSent: true,
        whatsappSent: waRes.ok,
        whatsappNotConfigured: Boolean(waRes.notConfigured),
        whatsappError: waRes.ok ? void 0 : waRes.error,
        whatsappFallbackUrl,
        notificationId: notifId
      });
      return;
    }
    const sevenDayIso = new Date(Date.now() + 7 * 24 * 60 * 60 * 1e3).toISOString();
    if (approvalStatus === "approved") {
      const wasAlreadyApproved = String(existing.approvalStatus || "").toLowerCase() === "approved";
      const nextApprovedAt = wasAlreadyApproved && existing.approvedAt ? String(existing.approvedAt) : nowIso;
      const nextFeaturedUntil = wasAlreadyApproved && existing.featuredUntil ? String(existing.featuredUntil) : sevenDayIso;
      db.prepare(
        "UPDATE users SET approvalStatus = ?, autoVerified = 0, isOnline = 1, rejectionReason = NULL, rejectedAt = NULL, approvedAt = ?, featuredUntil = ? WHERE id = ?"
      ).run(approvalStatus, nextApprovedAt, nextFeaturedUntil, req.params.id);
    } else {
      db.prepare(
        "UPDATE users SET approvalStatus = ?, autoVerified = 0, isOnline = 0, rejectionReason = NULL, rejectedAt = NULL WHERE id = ?"
      ).run(approvalStatus, req.params.id);
    }
    syncPartnerRegRow(approvalStatus, null);
    let waSent = false;
    if (approvalStatus === "approved") {
      db.prepare("UPDATE wallet_transactions SET status = 'Paid' WHERE userId = ? AND status = 'Unlocks on Approval'").run(
        req.params.id
      );
      const notifId = `notif_app_${Date.now()}`;
      const approveMsg = `Congratulations ${userName}! Your ${userRole === "driver" ? "Driver" : "Customer"} account is Approved & active.`;
      const waRes = await sendWhatsAppTextMessage(userPhone, `${appName}: ${approveMsg}`, settings);
      waSent = waRes.ok;
      db.prepare(`
        INSERT INTO app_notifications (id, userId, role, title, message, kind, whatsappSent, whatsappMessageId, createdAt, readAt)
        VALUES (?, ?, ?, ?, ?, 'approval', ?, ?, ?, NULL)
      `).run(
        notifId,
        req.params.id,
        userRole,
        "Account Approved \u2713",
        approveMsg,
        waRes.ok ? 1 : 0,
        waRes.messageId || null,
        nowIso
      );
    }
    const updated = db.prepare("SELECT * FROM users WHERE id = ?").get(req.params.id);
    if (userRole === "customer" && updated) {
      let updatedDocs = {};
      if (updated.customerDocsJson) {
        try {
          updatedDocs = JSON.parse(String(updated.customerDocsJson));
        } catch {
          updatedDocs = {};
        }
      }
      broadcastServerEvent("customer:approval-updated", {
        customer: {
          id: String(updated.id || req.params.id),
          name: String(updated.name || userName),
          mobile: String(updated.phone || ""),
          email: updated.email ? String(updated.email) : "",
          photoUrl: updated.photo ? String(updated.photo) : "",
          city: updated.city ? String(updated.city) : "",
          countryCode: String(updated.countryCode || "AE").toUpperCase(),
          approvalStatus,
          autoVerified: false,
          ...updatedDocs,
          rejectReason: void 0,
          approvedAt: updated.approvedAt ? String(updated.approvedAt) : void 0,
          createdAt: String(updated.createdAt || nowIso)
        }
      });
    }
    res.json({
      ok: true,
      user: updated ? { ...updated, isOnline: Boolean(updated.isOnline) } : null,
      appSent: approvalStatus === "approved",
      whatsappSent: waSent
    });
  };
  app.patch("/api/admin/drivers/:id", handleApproval);
  app.patch("/api/admin/users/:id/approval", handleApproval);
  app.delete("/api/admin/users/:id", (req, res) => {
    try {
      const targetId = String(req.params.id || "").trim();
      if (!targetId) {
        res.status(400).json({ error: "User id is required." });
        return;
      }
      const existing = db.prepare("SELECT id, role, name FROM users WHERE id = ?").get(targetId);
      const deleteTx = db.transaction(() => {
        db.prepare("DELETE FROM customer_auth_credentials WHERE userId = ?").run(targetId);
        db.prepare("DELETE FROM partner_auth_credentials WHERE userId = ?").run(targetId);
        db.prepare("DELETE FROM customer_documents WHERE userId = ?").run(targetId);
        db.prepare("DELETE FROM partner_documents WHERE partnerId = ?").run(targetId);
        db.prepare("DELETE FROM app_notifications WHERE userId = ?").run(targetId);
        db.prepare("DELETE FROM wallet_transactions WHERE userId = ?").run(targetId);
        db.prepare("DELETE FROM delivery_riders WHERE id = ?").run(targetId);
        db.prepare("DELETE FROM partner_registrations WHERE id = ?").run(targetId);
        db.prepare("DELETE FROM users WHERE id = ?").run(targetId);
      });
      deleteTx();
      broadcastServerEvent("customer:deleted", {
        userId: targetId,
        role: existing?.role || "customer"
      });
      broadcastServerEvent("partner:deleted", {
        partnerId: targetId,
        role: existing?.role || "driver"
      });
      res.json({ ok: true, deletedId: targetId });
    } catch (err) {
      console.error("Admin delete user error:", err);
      res.status(500).json({ error: "Could not delete user account." });
    }
  });
  app.patch("/api/admin/withdraws/:id", (req, res) => {
    const { status } = req.body;
    const tx = db.prepare("SELECT * FROM wallet_transactions WHERE id = ?").get(req.params.id);
    if (tx && status === "Rejected" && String(tx.status || "").toLowerCase() !== "rejected" && String(tx.txType || "") === "Withdraw") {
      const refundAmt = Math.abs(Number(tx.amountAed || 0));
      const uid = String(tx.userId || "");
      if (refundAmt > 0 && uid) {
        const usr = db.prepare("SELECT walletBalance FROM users WHERE id = ?").get(uid);
        if (usr) {
          const nextBal = Number((Number(usr.walletBalance || 0) + refundAmt).toFixed(2));
          db.prepare("UPDATE users SET walletBalance = ? WHERE id = ?").run(nextBal, uid);
        }
      }
    }
    db.prepare("UPDATE wallet_transactions SET status = ? WHERE id = ?").run(status, req.params.id);
    broadcastServerEvent("partner-withdrawal:updated", { source: "wallet", id: req.params.id, status });
    res.json({ ok: true });
  });
  app.post("/api/refunds", (req, res) => {
    const { orderId, requesterId, requesterRole, reason, amountAed, preferredMethod, bankName, accountNumber } = req.body;
    const rawOrderId = String(orderId || "GENERAL").trim().replace(/^#/, "");
    const cleanOrderId = rawOrderId || "GENERAL";
    const cleanReason = String(reason || "").trim();
    const role = requesterRole === "driver" ? "driver" : "customer";
    if (!cleanReason) {
      res.status(400).json({ error: "Please write a reason for refund before submitting." });
      return;
    }
    const order = cleanOrderId !== "GENERAL" ? db.prepare("SELECT * FROM orders WHERE id = ?").get(cleanOrderId) : void 0;
    if (cleanOrderId !== "GENERAL" && !order) {
      res.status(404).json({ error: `Order #${cleanOrderId} was not found.` });
      return;
    }
    const fallbackUserId = order ? String(role === "driver" ? order.driverId : order.customerId) : role === "driver" ? "u_drv_rashid" : "u_cust_tariq";
    const targetUserId = String(requesterId || fallbackUserId);
    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(targetUserId) || db.prepare("SELECT * FROM users WHERE id = ?").get(fallbackUserId) || db.prepare("SELECT * FROM users WHERE role = ? LIMIT 1").get(role);
    const parsedAmt = Number(amountAed);
    const requestedAmt = Number.isFinite(parsedAmt) && parsedAmt > 0 ? Number(parsedAmt.toFixed(2)) : order ? Number(Number(order.totalAmount || 0).toFixed(2)) : 0;
    if (requestedAmt <= 0) {
      res.status(400).json({ error: "Please enter a valid refund amount greater than 0." });
      return;
    }
    const validPrefMethod = preferredMethod === "bank" || preferredMethod === "mobile" || preferredMethod === "wallet" || preferredMethod === "cash" ? preferredMethod : null;
    const refund = {
      id: `ref_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      orderId: cleanOrderId,
      requesterId: String(user?.id || targetUserId),
      requesterRole: role,
      requesterName: String(
        user?.name || (order ? role === "driver" ? order.driverName : order.customerName : "User")
      ),
      requesterPhone: String(user?.phone || ""),
      requesterPhoto: String(
        user?.photo || (role === "driver" ? IMAGES.driverAvatar : IMAGES.customerAvatar)
      ),
      amountAed: requestedAmt,
      reason: cleanReason,
      status: "pending",
      refundMethod: validPrefMethod,
      bankName: bankName?.trim() || null,
      accountNumber: accountNumber?.trim() || null,
      adminNote: null,
      whatsappSent: 0,
      resolvedAt: null,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    db.prepare(`
      INSERT INTO refund_requests (
        id, orderId, requesterId, requesterRole, requesterName, requesterPhone, requesterPhoto,
        amountAed, reason, status, refundMethod, bankName, accountNumber, adminNote,
        whatsappSent, resolvedAt, createdAt
      ) VALUES (
        @id, @orderId, @requesterId, @requesterRole, @requesterName, @requesterPhone, @requesterPhoto,
        @amountAed, @reason, @status, @refundMethod, @bankName, @accountNumber, @adminNote,
        @whatsappSent, @resolvedAt, @createdAt
      )
    `).run(refund);
    res.json({ ok: true, refund: { ...refund, whatsappSent: false } });
  });
  app.post("/api/admin/refunds/:id/approve", async (req, res) => {
    const { method, bankName, accountNumber } = req.body;
    const existing = db.prepare("SELECT * FROM refund_requests WHERE id = ?").get(req.params.id);
    if (!existing) {
      res.status(404).json({ error: "Refund request not found." });
      return;
    }
    if (existing.status !== "pending") {
      res.status(400).json({ error: "This refund request has already been processed." });
      return;
    }
    const cleanMethod = method === "bank" || method === "mobile" || method === "wallet" ? method : "cash";
    const cleanBank = String(bankName || existing.bankName || "").trim();
    const cleanAccount = String(accountNumber || existing.accountNumber || "").trim();
    if ((cleanMethod === "bank" || cleanMethod === "mobile") && (!cleanBank || !cleanAccount)) {
      res.status(400).json({
        error: cleanMethod === "mobile" ? "Mobile Provider (e.g. JazzCash / Paytm / UPI) and Mobile Number are required." : "Bank Name and Account Number are required for Bank Refund."
      });
      return;
    }
    const amt = Number(existing.amountAed || 0);
    const amtFormatted = Number.isInteger(amt) ? String(amt) : amt.toFixed(2);
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const nextStatus = cleanMethod === "bank" ? "approved_bank" : cleanMethod === "mobile" ? "approved_mobile" : cleanMethod === "wallet" ? "approved_wallet" : "approved_cash";
    const methodWord = cleanMethod === "bank" ? "Bank" : cleanMethod === "mobile" ? "Mobile Account" : cleanMethod === "wallet" ? "Wallet Credit" : "Cash";
    const baseConfirmMessage = `Your Refund of ${amtFormatted} AED is Done by ${methodWord}.`;
    const orderTag = String(existing.orderId || "GENERAL") === "GENERAL" ? "General Refund" : `Order #${existing.orderId}`;
    const fullNotifyMessage = cleanMethod === "bank" || cleanMethod === "mobile" ? `${baseConfirmMessage} (${cleanBank} \xB7 ${cleanAccount}, ${orderTag})` : `${baseConfirmMessage} (${orderTag})`;
    const settings = getSettings();
    const reqPhone = String(existing.requesterPhone || "");
    const waRes = await sendWhatsAppTextMessage(
      reqPhone,
      `${(settings.masterConfig?.appName || "SMART DRIVE").toUpperCase()}: ${fullNotifyMessage}`,
      settings
    );
    const savedChannel = cleanMethod === "bank" || cleanMethod === "mobile" ? cleanBank : cleanMethod === "wallet" ? "SMART DRIVE Wallet" : "Cash";
    const savedAcct = cleanMethod === "bank" || cleanMethod === "mobile" ? cleanAccount : cleanMethod === "wallet" ? "In-App Wallet Balance" : "Hand Cash";
    db.prepare(`
      UPDATE refund_requests SET
        status = ?,
        refundMethod = ?,
        bankName = ?,
        accountNumber = ?,
        adminNote = ?,
        whatsappSent = ?,
        resolvedAt = ?
      WHERE id = ?
    `).run(
      nextStatus,
      cleanMethod,
      savedChannel,
      savedAcct,
      baseConfirmMessage,
      waRes.ok ? 1 : 0,
      nowIso,
      req.params.id
    );
    db.prepare(`
      INSERT INTO wallet_transactions (id, userId, roleScope, txType, title, subtitle, amountAed, amountText, status, bank, iban, orderId, iconName, isPositive, createdAt)
      VALUES (?, ?, ?, 'Refund', ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `).run(
      `tx_ref_${Date.now()}`,
      String(existing.requesterId),
      String(existing.requesterRole),
      `Refund Received \xB7 ${orderTag} (${methodWord})`,
      cleanMethod === "bank" || cleanMethod === "mobile" ? `${cleanBank} \u2022 ${cleanAccount}` : cleanMethod === "wallet" ? "Credited to In-App Wallet" : "Cash Refund Paid by Admin",
      amt,
      `+ ${amt.toFixed(2)} AED`,
      `Refunded by ${methodWord}`,
      savedChannel,
      savedAcct,
      String(existing.orderId || "GENERAL") === "GENERAL" ? null : `#${existing.orderId}`,
      "currency_exchange",
      nowIso
    );
    if (cleanMethod === "wallet" || cleanMethod === "bank" || cleanMethod === "mobile") {
      db.prepare("UPDATE users SET walletBalance = walletBalance + ? WHERE id = ?").run(
        amt,
        String(existing.requesterId)
      );
    }
    db.prepare(`
      INSERT INTO app_notifications (id, userId, role, title, message, kind, whatsappSent, whatsappMessageId, createdAt, readAt)
      VALUES (?, ?, ?, ?, ?, 'refund', ?, ?, ?, NULL)
    `).run(
      `notif_ref_${Date.now()}`,
      String(existing.requesterId),
      String(existing.requesterRole),
      `Refund Done by ${methodWord} \u2713`,
      fullNotifyMessage,
      waRes.ok ? 1 : 0,
      waRes.messageId || null,
      nowIso
    );
    if (String(existing.orderId || "GENERAL") !== "GENERAL") {
      db.prepare(`
        INSERT INTO chats (id, orderId, senderRole, senderName, msgType, text, mediaData, durationSec, lat, lng, address, time, createdAt)
        VALUES (?, ?, 'admin', 'Admin Refund Desk', 'text', ?, NULL, NULL, NULL, NULL, NULL, ?, ?)
      `).run(
        `msg_ref_${Date.now()}`,
        String(existing.orderId),
        fullNotifyMessage,
        (/* @__PURE__ */ new Date()).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        nowIso
      );
    }
    const updated = db.prepare("SELECT * FROM refund_requests WHERE id = ?").get(req.params.id);
    res.json({
      ok: true,
      refund: { ...updated, whatsappSent: Boolean(updated.whatsappSent) },
      messageText: baseConfirmMessage,
      appSent: true,
      whatsappSent: waRes.ok,
      whatsappNotConfigured: Boolean(waRes.notConfigured)
    });
  });
  app.post("/api/admin/refunds/:id/reject", async (req, res) => {
    const { reason } = req.body;
    const existing = db.prepare("SELECT * FROM refund_requests WHERE id = ?").get(req.params.id);
    if (!existing) {
      res.status(404).json({ error: "Refund request not found." });
      return;
    }
    if (existing.status !== "pending") {
      res.status(400).json({ error: "This refund request has already been processed." });
      return;
    }
    const rejectNote = String(reason || "").trim() || "Declined by Admin after verification.";
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    db.prepare(`
      UPDATE refund_requests SET
        status = 'rejected',
        adminNote = ?,
        resolvedAt = ?
      WHERE id = ?
    `).run(rejectNote, nowIso, req.params.id);
    db.prepare(`
      INSERT INTO app_notifications (id, userId, role, title, message, kind, whatsappSent, whatsappMessageId, createdAt, readAt)
      VALUES (?, ?, ?, ?, ?, 'refund', 0, NULL, ?, NULL)
    `).run(
      `notif_ref_rej_${Date.now()}`,
      String(existing.requesterId),
      String(existing.requesterRole),
      "Refund Request Rejected",
      `Your refund request (${Number(existing.amountAed || 0).toFixed(2)} AED) was declined: ${rejectNote}`,
      nowIso
    );
    const updated = db.prepare("SELECT * FROM refund_requests WHERE id = ?").get(req.params.id);
    res.json({
      ok: true,
      refund: { ...updated, whatsappSent: Boolean(updated.whatsappSent) }
    });
  });
  app.post("/api/admin/global-auto-transactions/:id/release", (req, res) => {
    const txRow = db.prepare("SELECT * FROM global_auto_transactions WHERE id = ?").get(req.params.id);
    if (!txRow) {
      res.status(404).json({ error: "Global transaction not found." });
      return;
    }
    if (txRow.status === "Success") {
      res.json({ ok: true, alreadyReleased: true, tx: txRow });
      return;
    }
    const orderId = String(txRow.orderId || "");
    const driverId = String(txRow.driverId || "");
    const driverShareAed = Number(txRow.driverShareAed || 0);
    const commPct = Number(txRow.adminCommissionPct || 18);
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const order = orderId ? db.prepare("SELECT * FROM orders WHERE id = ?").get(orderId) : void 0;
    const isCash = order && String(order.paymentMethod) === "cash";
    if (driverId && !isCash && driverShareAed > 0) {
      const drvRow = db.prepare("SELECT companyDue FROM users WHERE id = ?").get(driverId);
      const curDue = Math.max(0, Number(drvRow?.companyDue || 0));
      const autoCut = Number(Math.min(curDue, driverShareAed).toFixed(2));
      const netShareAfterCut = Number(Math.max(0, driverShareAed - autoCut).toFixed(2));
      db.prepare(`
        UPDATE users SET
          walletBalance = walletBalance + ?,
          companyDue = MAX(0, COALESCE(companyDue, 0) - ?),
          totalCompanyDeducted = COALESCE(totalCompanyDeducted, 0) + ?
        WHERE id = ?
      `).run(netShareAfterCut, autoCut, autoCut, driverId);
      db.prepare(`
        INSERT INTO wallet_transactions (id, userId, roleScope, txType, title, subtitle, amountAed, amountText, status, bank, iban, orderId, iconName, isPositive, createdAt)
        VALUES (?, ?, 'driver', 'Trip Earning', ?, ?, ?, ?, 'Paid', 'Admin Global Account', 'Driver Wallet', ?, 'local_shipping', 1, ?)
      `).run(
        `tx_rel_${Date.now()}`,
        driverId,
        `Admin Released Payout \xB7 Order #${orderId}`,
        autoCut > 0 ? `Released (${100 - commPct}% Share) \xB7 Company Auto-Cut -${autoCut.toFixed(2)} AED` : `Released from Global Escrow (${100 - commPct}% Driver Share)`,
        netShareAfterCut,
        `+ ${netShareAfterCut.toFixed(2)} AED`,
        orderId,
        nowIso
      );
      if (autoCut > 0) {
        db.prepare(`
          INSERT INTO wallet_transactions (id, userId, roleScope, txType, title, subtitle, amountAed, amountText, status, bank, iban, orderId, iconName, isPositive, createdAt)
          VALUES (?, ?, 'driver', 'Cash Payment', ?, ?, ?, ?, 'Auto Deducted', 'Company Balance Auto-Cut', 'HQ', ?, 'verified', 0, ?)
        `).run(
          `tx_relcut_${Date.now()}`,
          driverId,
          `Company Balance Auto-Cut \xB7 Order #${orderId}`,
          `Automatically deducted from released payout #${orderId}`,
          autoCut,
          `- ${autoCut.toFixed(2)} AED`,
          orderId,
          nowIso
        );
      }
    }
    if (orderId) {
      db.prepare("UPDATE orders SET autoSettled = 1 WHERE id = ?").run(orderId);
    }
    db.prepare("UPDATE global_auto_transactions SET status = 'Success', settledAt = COALESCE(settledAt, ?) WHERE id = ?").run(
      nowIso,
      req.params.id
    );
    const updated = db.prepare("SELECT * FROM global_auto_transactions WHERE id = ?").get(req.params.id);
    res.json({ ok: true, tx: updated });
  });
  app.get("/api/admin/otp-settings", (req, res) => {
    const settings = getSettings();
    const mc = mergeMasterConfig(settings.masterConfig);
    res.json({
      ...sanitizeSettingsForClient(settings, req).otpGatewayStatus,
      whatsappBusinessNumber: mc.whatsappBusinessNumber || "",
      whatsappPhoneNumberId: mc.whatsappPhoneNumberId || "",
      whatsappAccessToken: mc.whatsappAccessToken || "",
      whatsappTemplateName: mc.whatsappTemplateName || "",
      firebaseApiKey: mc.firebaseApiKey || "",
      otpMode: mc.otpMode,
      adminLiveOtpChannel: mc.adminLiveOtpChannel
    });
  });
  app.patch("/api/admin/settings", (req, res) => {
    const { companyContact, companyWhatsApp, commissionPct, masterConfig } = req.body;
    const settings = getSettings();
    if (companyContact) settings.companyContact = companyContact;
    if (typeof companyWhatsApp === "string" && companyWhatsApp.trim()) {
      const prevContact = settings.companyContact && typeof settings.companyContact === "object" ? settings.companyContact : { ...DEFAULT_COMPANY_CONTACT };
      settings.companyContact = {
        ...prevContact,
        whatsapp: companyWhatsApp.trim()
      };
    }
    if (typeof commissionPct === "number" && Number.isFinite(commissionPct)) {
      settings.commissionPct = clampCommPct(commissionPct, settings.commissionPct ?? 18);
    }
    if (masterConfig) {
      const prevConfig = mergeMasterConfig(settings.masterConfig);
      const nextPayload = { ...masterConfig };
      if (nextPayload.whatsappAccessToken === "" && !("whatsappPhoneNumberId" in nextPayload) && !("whatsappBusinessNumber" in nextPayload)) {
        nextPayload.whatsappAccessToken = prevConfig.whatsappAccessToken;
      }
      if (nextPayload.vehicleCommissions) {
        nextPayload.vehicleCommissions = {
          ...prevConfig.vehicleCommissions,
          ...nextPayload.vehicleCommissions
        };
      }
      const merged = mergeMasterConfig({ ...prevConfig, ...nextPayload });
      const hasWaCreds = Boolean(merged.whatsappPhoneNumberId?.trim() && merged.whatsappAccessToken?.trim());
      if (hasWaCreds && !("otpMode" in nextPayload)) {
        merged.otpMode = "live";
      }
      merged.vatPct = Math.max(0, Math.min(100, Number(merged.vatPct ?? 5)));
      merged.welcomeBonusAed = Math.max(0, Number(merged.welcomeBonusAed ?? 50));
      merged.referralBonusAed = Math.max(0, Number(merged.referralBonusAed ?? 50));
      merged.customerReferralBonusAed = Math.max(
        0,
        Number(merged.customerReferralBonusAed ?? merged.referralBonusAed ?? 25)
      );
      merged.partnerReferralBonusAed = Math.max(
        0,
        Number(merged.partnerReferralBonusAed ?? merged.referralBonusAed ?? 60)
      );
      merged.targetTrips = Math.max(1, Math.round(Number(merged.targetTrips ?? 10)));
      merged.targetBonusAed = Math.max(0, Number(merged.targetBonusAed ?? 100));
      merged.driverSearchRadiusKm = clampSearchRadiusKm(merged.driverSearchRadiusKm, 20);
      settings.masterConfig = merged;
      settings.serviceRadiusKm = {
        ...normalizeServiceRadiusMapServer(settings.serviceRadiusKm, merged.driverSearchRadiusKm),
        drive: merged.driverSearchRadiusKm
      };
    }
    saveSettings(settings);
    const syncedConfig = mergeMasterConfig(settings.masterConfig);
    syncVehiclesTable(syncedConfig, clampCommPct(settings.commissionPct, 18));
    if (masterConfig && ("autoVerifyDocuments" in masterConfig || "autoApproveDocs6Hours" in masterConfig)) {
      broadcastServerEvent("settings:auto-verify-updated", {
        autoVerifyDocuments: Boolean(syncedConfig.autoVerifyDocuments),
        autoApproveDocs6Hours: syncedConfig.autoApproveDocs6Hours !== false
      });
    }
    if (masterConfig && "balanceVisibility" in masterConfig && syncedConfig.balanceVisibility) {
      broadcastServerEvent("settings:balance-visibility-updated", {
        balanceVisibility: syncedConfig.balanceVisibility
      });
    }
    res.json({ ok: true, ...sanitizeSettingsForClient(settings, req) });
  });
  app.get("/api/admin/service-radius", (_req, res) => {
    const settings = getSettings();
    const serviceRadiusKm = normalizeServiceRadiusMapServer(
      settings.serviceRadiusKm,
      settings.masterConfig?.driverSearchRadiusKm ?? 20
    );
    res.json({ ok: true, serviceRadiusKm });
  });
  app.patch("/api/admin/service-radius", (req, res) => {
    const body = req.body || {};
    const incoming = body.serviceRadiusKm && typeof body.serviceRadiusKm === "object" ? body.serviceRadiusKm : {};
    const settings = getSettings();
    const prevMap = normalizeServiceRadiusMapServer(
      settings.serviceRadiusKm,
      settings.masterConfig?.driverSearchRadiusKm ?? 20
    );
    const nextMap = { ...prevMap };
    for (const key of Object.keys(DEFAULT_SERVICE_RADIUS_KM_SERVER)) {
      if (incoming[key] !== void 0 && incoming[key] !== null) {
        nextMap[key] = clampSearchRadiusKm(incoming[key], prevMap[key] ?? 50);
      }
    }
    settings.serviceRadiusKm = nextMap;
    if (nextMap.drive !== void 0) {
      settings.masterConfig = mergeMasterConfig({
        ...settings.masterConfig,
        driverSearchRadiusKm: nextMap.drive
      });
    }
    saveSettings(settings);
    broadcastServerEvent("settings:service-radius-updated", { serviceRadiusKm: nextMap });
    res.json({ ok: true, serviceRadiusKm: nextMap });
  });
  const ADMIN_TOKEN_SECRET = process.env.ADMIN_SESSION_SECRET || crypto.randomBytes(32).toString("hex");
  const ALLOWED_PORTAL_ROLES = /* @__PURE__ */ new Set([
    "super_admin",
    "manager",
    "clerk",
    "supervisor",
    "bike_admin",
    "pickup_admin",
    "recovery_admin",
    "spa_admin",
    "eats_admin",
    "mart_admin",
    "marketplace_admin",
    "homeservices_admin",
    "sub_admin",
    "support_admin",
    "account_admin"
  ]);
  const ALLOWED_ADMIN_SECTIONS = /* @__PURE__ */ new Set([
    "owner-live",
    "managers",
    "dashboard",
    "live-orders",
    "partner-management",
    "services-hub",
    "km-range",
    "manage-services",
    "my-commission",
    "credit-udhar",
    "company-accounts",
    "payment-proofs",
    "payment-settings",
    "referral-tracking",
    "customer-partner-accounts",
    "roles",
    "users-partners",
    "users",
    "providers",
    "spa",
    "drive",
    "eats",
    "marketplace",
    "homeservices",
    "mart",
    "taxi",
    "delivery-boys",
    "delivery-cash",
    "delivery-emergency",
    "delivery-accidents",
    "commission-settings",
    "payments",
    "payouts",
    "promos",
    "notifications",
    "support",
    "reviews",
    "city-settings",
    "reports"
  ]);
  function sanitizeAllowedSections(raw) {
    if (!Array.isArray(raw)) return [];
    let customIds = null;
    try {
      const settings = getSettings();
      const svcs = Array.isArray(settings.services) ? settings.services : [];
      customIds = new Set(svcs.map((s) => String(s?.id || "").trim()).filter(Boolean));
    } catch {
      customIds = null;
    }
    const seen = /* @__PURE__ */ new Set();
    const out = [];
    for (const entry of raw) {
      const id = String(entry || "").trim();
      const isValid = ALLOWED_ADMIN_SECTIONS.has(id) || Boolean(customIds && customIds.has(id));
      if (isValid && !seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
    return out;
  }
  function hashPortalPassword(password) {
    const salt = crypto.randomBytes(16).toString("hex");
    const derived = crypto.scryptSync(password.trim(), salt, 64).toString("hex");
    return `${salt}:${derived}`;
  }
  function verifyPortalPassword(password, storedHash) {
    const [salt, keyHex] = String(storedHash || "").split(":");
    if (!salt || !keyHex) return false;
    try {
      const derivedBuf = crypto.scryptSync(password.trim(), salt, 64);
      const keyBuf = Buffer.from(keyHex, "hex");
      if (derivedBuf.length !== keyBuf.length) return false;
      return crypto.timingSafeEqual(derivedBuf, keyBuf);
    } catch {
      return false;
    }
  }
  function signAdminPortalToken(payload) {
    const body = Buffer.from(
      JSON.stringify({ ...payload, iat: Date.now(), exp: Date.now() + 7 * 24 * 60 * 60 * 1e3 })
    ).toString("base64url");
    const sig = crypto.createHmac("sha256", ADMIN_TOKEN_SECRET).update(body).digest("base64url");
    return `${body}.${sig}`;
  }
  function parseCookieValue(cookieHeader, name) {
    if (!cookieHeader) return "";
    for (const part of cookieHeader.split(";")) {
      const idx = part.indexOf("=");
      if (idx <= 0) continue;
      const k = part.slice(0, idx).trim();
      if (k === name) {
        return decodeURIComponent(part.slice(idx + 1).trim());
      }
    }
    return "";
  }
  function setAdminPortalCookie(res, token) {
    res.setHeader(
      "Set-Cookie",
      `sc_admin_portal_token=${encodeURIComponent(token)}; Path=/; Max-Age=${7 * 24 * 60 * 60}; HttpOnly; Secure; SameSite=None; Partitioned`
    );
  }
  function clearAdminPortalCookie(res) {
    res.setHeader(
      "Set-Cookie",
      "sc_admin_portal_token=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned"
    );
  }
  function verifyAdminPortalToken(req) {
    const authHeader = String(req.headers.authorization || "");
    const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const cookieToken = parseCookieValue(req.headers.cookie, "sc_admin_portal_token");
    const token = bearerToken || cookieToken;
    if (!token || !token.includes(".")) return null;
    if (!bearerToken && cookieToken && ["POST", "PUT", "PATCH", "DELETE"].includes(req.method.toUpperCase())) {
      const xrw = String(req.headers["x-requested-with"] || "");
      const origin = String(req.headers.origin || "");
      const host = String(req.headers["x-forwarded-host"] || req.headers.host || "");
      const originHostOk = Boolean(origin && host && origin.includes(host));
      if (xrw !== "SmartChoiceAdmin" && !originHostOk) {
        return null;
      }
    }
    const [body, sig] = token.split(".");
    if (!body || !sig) return null;
    const expectedSig = crypto.createHmac("sha256", ADMIN_TOKEN_SECRET).update(body).digest("base64url");
    try {
      const sigBuf = Buffer.from(sig);
      const expBuf = Buffer.from(expectedSig);
      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
      const decoded = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
      if (!decoded?.id || decoded.exp < Date.now()) return null;
      const dbRow = db.prepare("SELECT id, role, email, status FROM admin_accounts WHERE id = ?").get(decoded.id);
      if (!dbRow || dbRow.status !== "ACTIVE") return null;
      return { id: dbRow.id, role: dbRow.role, email: dbRow.email };
    } catch {
      return null;
    }
  }
  function normalizePortalPhoneDigits(raw) {
    return String(raw || "").replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776));
  }
  function adminMobileCoreDigits(raw) {
    let digits = normalizePortalPhoneDigits(raw).replace(/\D/g, "");
    if (digits.startsWith("00")) digits = digits.slice(2);
    if (digits.startsWith("971") && digits.length >= 12) digits = digits.slice(3);
    else if (digits.startsWith("966") && digits.length >= 12) digits = digits.slice(3);
    else if (digits.startsWith("92") && digits.length >= 12) digits = digits.slice(2);
    else if (digits.startsWith("91") && digits.length >= 12) digits = digits.slice(2);
    else if (digits.startsWith("44") && digits.length >= 12) digits = digits.slice(2);
    digits = digits.replace(/^0+/, "");
    return digits;
  }
  function adminPortalPhonesMatch(a, b) {
    const da = adminMobileCoreDigits(a);
    const dbDigits = adminMobileCoreDigits(b);
    if (!da || !dbDigits || da.length < 7 || dbDigits.length < 7) return false;
    if (da === dbDigits || da.slice(-9) === dbDigits.slice(-9)) return true;
    if (da.length <= 8 || dbDigits.length <= 8) {
      return da.slice(-7) === dbDigits.slice(-7);
    }
    return phoneNumbersMatch(normalizePortalPhoneDigits(a), normalizePortalPhoneDigits(b));
  }
  function formatAdminPhoneToE164Server(raw) {
    const trimmed = String(raw || "").trim();
    let digits = trimmed.replace(/\D/g, "");
    if (!digits) return "";
    if (trimmed.startsWith("+")) return `+${digits}`;
    if (digits.startsWith("00")) return `+${digits.slice(2)}`;
    if (digits.startsWith("923") && digits.length === 12) return `+${digits}`;
    if (digits.startsWith("03") && digits.length === 11) return `+92${digits.slice(1)}`;
    if (digits.startsWith("3") && digits.length === 10) return `+92${digits}`;
    if (digits.startsWith("971") && digits.length >= 11) return `+${digits}`;
    if (digits.startsWith("05") && digits.length === 10) return `+971${digits.slice(1)}`;
    if (digits.startsWith("5") && digits.length === 9) return `+971${digits}`;
    digits = digits.replace(/^0+/, "");
    return `+${digits}`;
  }
  function maskPhone(raw) {
    const clean = String(raw || "").trim();
    if (clean.length <= 4) return clean;
    return `\u2022\u2022\u2022\u2022${clean.slice(-4)}`;
  }
  function isSafeAdminPhotoUrl(url) {
    if (!url) return true;
    if (url.length > 25e5) return false;
    if (url.startsWith("/assets/") || url.startsWith("https://") || url.startsWith("http://")) {
      return true;
    }
    return /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(url);
  }
  function sanitizeAdminPortalRow(row) {
    let permissions = {
      canEditSubProfiles: false,
      canManagePhotos: false,
      canEditContacts: false,
      canManageAreaMap: false,
      canEditItemCommission: false,
      canBlockUnblock: false,
      canVerifyDocuments: false,
      canEditPrices: false,
      canEditOrderStatus: false
    };
    try {
      permissions = { ...permissions, ...JSON.parse(row.permissionsJson || "{}") };
    } catch {
    }
    let allowedSections;
    if (row.allowedSectionsJson) {
      try {
        const parsed = JSON.parse(row.allowedSectionsJson);
        if (Array.isArray(parsed)) {
          allowedSections = sanitizeAllowedSections(parsed);
        }
      } catch {
      }
    }
    return {
      id: row.id,
      name: row.name,
      idNumber: row.idNumber,
      mobileNumber: row.mobileNumber,
      email: row.email,
      password: "",
      pinCode: row.pinCode || "12345678",
      designation: row.designation || "",
      allowedSections,
      photoUrl: row.photoUrl || "",
      faceIdEnabled: false,
      role: row.role,
      status: row.status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
      active: row.status !== "INACTIVE",
      permissions,
      lastLoginAt: row.lastLoginAt || void 0,
      createdAt: row.createdAt
    };
  }
  function findAdminAccountByMobile(mobile) {
    const normalizedInput = normalizePortalPhoneDigits(mobile);
    const rows = db.prepare("SELECT * FROM admin_accounts").all();
    const directMatch = rows.find((r) => adminPortalPhonesMatch(r.mobileNumber, normalizedInput));
    if (directMatch) return directMatch;
    const settings = getSettings();
    const ma = settings.masterAdmin;
    const isMasterMatch = adminPortalPhonesMatch(String(ma?.mobile || ""), normalizedInput) || adminPortalPhonesMatch(SUPER_ADMIN_DEFAULT_MOBILE, normalizedInput) || adminPortalPhonesMatch(String(settings.companyContact?.whatsapp || ""), normalizedInput) || adminPortalPhonesMatch(String(settings.companyContact?.phone || ""), normalizedInput);
    if (isMasterMatch) {
      const preferredSuper = rows.find((r) => r.role === "super_admin" && r.status === "ACTIVE") || rows.find((r) => r.id === "staff-faisal-super") || rows.find((r) => r.id === "staff-super-1");
      if (preferredSuper) return preferredSuper;
      const superId = "staff-master-super";
      const nowIso = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
      const superPerms = {
        canEditSubProfiles: true,
        canManagePhotos: true,
        canEditContacts: true,
        canManageAreaMap: true,
        canEditItemCommission: true,
        canBlockUnblock: true,
        canVerifyDocuments: true,
        canEditPrices: true,
        canEditOrderStatus: true
      };
      db.prepare(`
        INSERT OR IGNORE INTO admin_accounts (
          id, name, idNumber, mobileNumber, email, passwordHash, pinCode, role, status, permissionsJson, lastLoginAt, createdAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'super_admin', 'ACTIVE', ?, NULL, ?)
      `).run(
        superId,
        String(ma?.name || DEFAULT_MASTER_ADMIN.name || "Super Admin"),
        "ADM-MASTER-001",
        String(ma?.mobile || SUPER_ADMIN_DEFAULT_MOBILE),
        String(ma?.gmail || DEFAULT_MASTER_ADMIN.gmail || "admin@smartchoice.ae").toLowerCase(),
        hashPortalPassword(String(ma?.pin || SUPER_ADMIN_DEFAULT_PIN || "12345678")),
        String(ma?.pin || "12345678"),
        JSON.stringify(superPerms),
        nowIso
      );
      return db.prepare("SELECT * FROM admin_accounts WHERE id = ?").get(superId) ?? null;
    }
    const managers = Array.isArray(settings.managers) ? settings.managers : [];
    const matchedMgr = managers.find((m) => adminPortalPhonesMatch(String(m.mobile || ""), normalizedInput));
    if (matchedMgr) {
      const mgrEmail = `${String(matchedMgr.id || "mgr").replace(/[^a-zA-Z0-9._-]/g, "")}@manager.smartchoice.ae`.toLowerCase();
      const mgrId = `staff-mgr-${String(matchedMgr.id || Date.now())}`;
      const existingMgrRow = db.prepare("SELECT * FROM admin_accounts WHERE id = ? OR LOWER(TRIM(email)) = ?").get(mgrId, mgrEmail);
      if (existingMgrRow) return existingMgrRow;
      const mgrPerms = {
        canEditSubProfiles: false,
        canManagePhotos: false,
        canEditContacts: false,
        canManageAreaMap: false,
        canEditItemCommission: false,
        canBlockUnblock: false,
        canVerifyDocuments: false,
        canEditPrices: false,
        canEditOrderStatus: false
      };
      db.prepare(`
        INSERT OR IGNORE INTO admin_accounts (
          id, name, idNumber, mobileNumber, email, passwordHash, pinCode, role, status, permissionsJson, lastLoginAt, createdAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'manager', ?, ?, NULL, ?)
      `).run(
        mgrId,
        String(matchedMgr.name || "Manager"),
        String(matchedMgr.id || mgrId),
        String(matchedMgr.mobile || normalizedInput),
        mgrEmail,
        hashPortalPassword(String(matchedMgr.pin || "123456")),
        String(matchedMgr.pin || "12345678"),
        matchedMgr.active === false ? "INACTIVE" : "ACTIVE",
        JSON.stringify(mgrPerms),
        (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)
      );
      return db.prepare("SELECT * FROM admin_accounts WHERE id = ?").get(mgrId) ?? null;
    }
    return null;
  }
  function nowPortalClock() {
    return (/* @__PURE__ */ new Date()).toLocaleString([], {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    });
  }
  function timingSafeStringMatch(input, expected) {
    const a = crypto.createHash("sha256").update(String(input || "").trim(), "utf8").digest();
    const b = crypto.createHash("sha256").update(String(expected || "").trim(), "utf8").digest();
    return crypto.timingSafeEqual(a, b);
  }
  app.get("/api/admin-portal/register-status", (_req, res) => {
    const passcodeConfigured = Boolean(String(process.env.ADMIN_REGISTRATION_PASSCODE || "").trim());
    const claimedRow = db.prepare("SELECT key FROM admin_settings WHERE key = 'star_admin_setup_claimed'").get();
    res.json({
      ok: true,
      passcodeRequired: passcodeConfigured,
      claimed: Boolean(claimedRow)
    });
  });
  app.post("/api/admin-portal/register", (req, res) => {
    const authUser = verifyAdminPortalToken(req);
    const isSuperAdminToken = Boolean(authUser && authUser.role === "super_admin");
    const {
      name,
      idNumber,
      mobileNumber,
      email,
      password,
      role,
      pinCode,
      designation,
      allowedSections,
      starRegister,
      registrationPasscode,
      authorizerEmail,
      authorizerPin
    } = req.body;
    const isStarRegister = Boolean(starRegister) && !isSuperAdminToken;
    if (!isSuperAdminToken && !isStarRegister) {
      res.status(403).json({ error: "Public admin registration is disabled. Super Admin login required." });
      return;
    }
    const cleanName = String(name || "").trim();
    const rawIdNum = String(idNumber || "").trim();
    const cleanMobile = String(mobileNumber || "").trim();
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanPass = String(password || "").trim();
    const cleanRole = String(role || "manager").trim();
    const cleanDesignation = String(designation || "").trim().slice(0, 60);
    const cleanAllowedSections = Array.isArray(allowedSections) ? sanitizeAllowedSections(allowedSections) : null;
    const rawPinDigits = String(pinCode || "").replace(/\D/g, "").slice(0, 8);
    const isSuperCreatingSubAccount = isSuperAdminToken && cleanRole !== "super_admin";
    const cleanIdNum = rawIdNum || (isSuperCreatingSubAccount ? `MGR-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 90)}` : "");
    if (!cleanName) {
      res.status(400).json({ error: "Name is required." });
      return;
    }
    if (!cleanIdNum) {
      res.status(400).json({ error: "ID Number is required." });
      return;
    }
    if (cleanMobile) {
      if (adminMobileCoreDigits(cleanMobile).length < 7) {
        res.status(400).json({ error: "Valid Mobile Number is required." });
        return;
      }
    } else if (!isSuperCreatingSubAccount) {
      res.status(400).json({ error: "Valid Mobile Number is required." });
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: "Valid Email address is required." });
      return;
    }
    if (cleanPass.length < 6) {
      res.status(400).json({ error: "Password must be at least 6 characters." });
      return;
    }
    if (isStarRegister && (rawPinDigits.length < 4 || rawPinDigits.length > 8)) {
      res.status(400).json({ error: "Please enter a 4 to 8 digit PIN Code." });
      return;
    }
    if (!ALLOWED_PORTAL_ROLES.has(cleanRole)) {
      res.status(400).json({ error: "Please select a valid Admin Role." });
      return;
    }
    const isDefaultSuperAdminReg = cleanEmail === "smartchoiceservice1@gmail.com" && cleanRole === "super_admin" && rawPinDigits === "12345678";
    let targetStatus = "ACTIVE";
    let shouldMarkSetupClaimed = false;
    if (isStarRegister) {
      const configuredPasscode = String(process.env.ADMIN_REGISTRATION_PASSCODE || "").trim();
      const providedPasscode = String(registrationPasscode || "").trim();
      const cleanAuthEmail = String(authorizerEmail || "").trim().toLowerCase();
      const cleanAuthPin = String(authorizerPin || "").replace(/\D/g, "").slice(0, 8);
      if (isDefaultSuperAdminReg) {
        targetStatus = "ACTIVE";
      } else if (configuredPasscode) {
        if (!providedPasscode || !timingSafeStringMatch(providedPasscode, configuredPasscode)) {
          res.status(403).json({ error: "Valid Registration Passcode is required." });
          return;
        }
        targetStatus = "ACTIVE";
      } else if (cleanAuthEmail || cleanAuthPin) {
        if (!cleanAuthEmail || !cleanAuthPin) {
          res.status(400).json({ error: "Please provide both Super Admin Email and PIN Code." });
          return;
        }
        const isDefaultAuthorizer = cleanAuthEmail === "smartchoiceservice1@gmail.com" && timingSafeStringMatch(cleanAuthPin, "12345678");
        const authorizer = isDefaultAuthorizer ? { id: "default-super-authorizer", role: "super_admin", pinCode: "12345678", status: "ACTIVE" } : db.prepare("SELECT id, role, pinCode, status FROM admin_accounts WHERE LOWER(TRIM(email)) = ? AND role = 'super_admin' AND status = 'ACTIVE'").get(cleanAuthEmail);
        if (!authorizer || !timingSafeStringMatch(cleanAuthPin, authorizer.pinCode || "")) {
          res.status(403).json({ error: "Invalid Super Admin Email or PIN authorization." });
          return;
        }
        targetStatus = "ACTIVE";
      } else {
        const claimedRow = db.prepare("SELECT key FROM admin_settings WHERE key = 'star_admin_setup_claimed'").get();
        if (!claimedRow) {
          targetStatus = "ACTIVE";
          shouldMarkSetupClaimed = true;
        } else if (cleanRole === "super_admin") {
          res.status(403).json({
            error: "Super Admin registration requires Super Admin Email & PIN authorization or server Registration Passcode."
          });
          return;
        } else {
          targetStatus = "INACTIVE";
        }
      }
    }
    const existingEmail = db.prepare("SELECT id FROM admin_accounts WHERE LOWER(TRIM(email)) = ?").get(cleanEmail);
    if (existingEmail) {
      res.status(409).json({ error: "This Email Already Exists" });
      return;
    }
    if (!isDefaultSuperAdminReg && cleanMobile) {
      const existingMobile = findAdminAccountByMobile(cleanMobile);
      if (existingMobile) {
        res.status(409).json({ error: "This Mobile Number Already Exists" });
        return;
      }
    }
    const isFullPerms = cleanRole === "super_admin" || cleanRole === "sub_admin" || cleanRole === "manager";
    const isServiceAdmin = [
      "manager",
      "clerk",
      "supervisor",
      "spa_admin",
      "eats_admin",
      "mart_admin",
      "marketplace_admin",
      "homeservices_admin",
      "bike_admin",
      "pickup_admin",
      "recovery_admin"
    ].includes(cleanRole);
    const permissions = {
      canEditSubProfiles: cleanRole === "super_admin" || cleanRole === "sub_admin",
      canManagePhotos: isFullPerms || cleanRole !== "account_admin",
      canEditContacts: isFullPerms,
      canManageAreaMap: isFullPerms || cleanRole === "bike_admin" || cleanRole === "pickup_admin" || cleanRole === "recovery_admin",
      canEditItemCommission: isFullPerms || isServiceAdmin,
      canBlockUnblock: isFullPerms,
      canVerifyDocuments: isFullPerms || cleanRole !== "support_admin",
      canEditPrices: isFullPerms || isServiceAdmin || cleanRole !== "support_admin",
      canEditOrderStatus: isFullPerms || cleanRole !== "account_admin"
    };
    const cleanPin = rawPinDigits || "12345678";
    const newId = isDefaultSuperAdminReg ? "staff-smartchoice-super" : `staff-${Date.now()}`;
    const createdAt = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    const createAdminTx = db.transaction(() => {
      if (shouldMarkSetupClaimed) {
        const claimRes = db.prepare(`INSERT OR IGNORE INTO admin_settings (key, valueJson) VALUES ('star_admin_setup_claimed', '"done"')`).run();
        if (claimRes.changes === 0 && cleanRole === "super_admin") {
          throw new Error("SETUP_ALREADY_CLAIMED_FOR_SUPER");
        }
        if (claimRes.changes === 0) {
          targetStatus = "INACTIVE";
        }
      }
      db.prepare(`
        INSERT INTO admin_accounts (
          id, name, idNumber, mobileNumber, email, passwordHash, pinCode, designation, allowedSectionsJson, role, status, permissionsJson, lastLoginAt, createdAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
      `).run(
        newId,
        cleanName,
        cleanIdNum,
        cleanMobile,
        cleanEmail,
        hashPortalPassword(cleanPass),
        cleanPin,
        cleanDesignation || null,
        cleanAllowedSections ? JSON.stringify(cleanAllowedSections) : cleanRole === "super_admin" ? null : JSON.stringify([]),
        cleanRole,
        targetStatus,
        JSON.stringify(permissions),
        createdAt
      );
    });
    try {
      createAdminTx();
    } catch (err) {
      if (err instanceof Error && err.message === "SETUP_ALREADY_CLAIMED_FOR_SUPER") {
        res.status(403).json({
          error: "Super Admin registration requires Super Admin Email & PIN authorization."
        });
        return;
      }
      throw err;
    }
    const createdRow = db.prepare("SELECT * FROM admin_accounts WHERE id = ?").get(newId);
    const sanitized = sanitizeAdminPortalRow(createdRow);
    if (isStarRegister && targetStatus === "ACTIVE") {
      const token = signAdminPortalToken({ id: createdRow.id, role: createdRow.role, email: createdRow.email });
      setAdminPortalCookie(res, token);
      res.json({
        ok: true,
        pendingApproval: false,
        message: "Admin Account Registered Successfully!",
        staff: sanitized,
        adminToken: token
      });
      return;
    }
    res.json({
      ok: true,
      pendingApproval: targetStatus === "INACTIVE",
      message: targetStatus === "INACTIVE" ? "Admin Registration Submitted! A Super Admin must approve your account before login." : "Admin Account Created Successfully, Now Login",
      staff: sanitized
    });
  });
  app.post("/api/admin-portal/login", (req, res) => {
    const { email, identifier, password, pinCode, portalMode } = req.body;
    const isManagerLogin = portalMode === "manager";
    const rawIdentifier = String(identifier || email || "").trim();
    const cleanEmail = rawIdentifier.toLowerCase();
    const cleanPhoneDigits = rawIdentifier.replace(/[^\d+]/g, "");
    const cleanPass = String(password || "").trim();
    const cleanPin = String(pinCode || "").trim();
    if (isManagerLogin) {
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        res.status(400).json({ error: "Please enter a valid Email address." });
        return;
      }
    } else if (!cleanEmail || cleanEmail.length < 2) {
      res.status(400).json({ error: "Please enter your Admin-Issued Email or ID." });
      return;
    }
    if (!cleanPass) {
      res.status(400).json({ error: "Please enter Password." });
      return;
    }
    if (!isManagerLogin && !/^\d{4,8}$/.test(cleanPin)) {
      res.status(400).json({ error: "Please enter your PIN Code (4-8 digits)." });
      return;
    }
    let row = isManagerLogin ? db.prepare("SELECT * FROM admin_accounts WHERE LOWER(TRIM(email)) = ?").get(cleanEmail) : db.prepare(
      `SELECT * FROM admin_accounts
             WHERE LOWER(TRIM(email)) = ?
                OR LOWER(TRIM(idNumber)) = ?
                OR (? != '' AND REPLACE(REPLACE(REPLACE(TRIM(mobileNumber), ' ', ''), '-', ''), '+', '') = REPLACE(?, '+', ''))`
    ).get(cleanEmail, cleanEmail, cleanPhoneDigits, cleanPhoneDigits);
    if (!row && !isManagerLogin && cleanPhoneDigits.length >= 7) {
      row = findAdminAccountByMobile(rawIdentifier) ?? void 0;
    }
    if (!row && !isManagerLogin && cleanEmail === "smartchoiceservice1@gmail.com") {
      if (cleanPass.length < 6) {
        res.status(400).json({ error: "Password must be at least 6 characters." });
        return;
      }
      if (!timingSafeStringMatch(cleanPin, "12345678")) {
        res.status(401).json({
          error: "Incorrect PIN Code. Default Super Admin PIN is 12345678."
        });
        return;
      }
      const fallbackMobile = findAdminAccountByMobile("+971588070355") ? "+971509990001" : "+971588070355";
      const defaultSuperId = "staff-smartchoice-super";
      const createdAt = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
      const superAdminPermissions = {
        canEditSubProfiles: true,
        canManagePhotos: true,
        canEditContacts: true,
        canManageAreaMap: true,
        canEditItemCommission: true,
        canBlockUnblock: true,
        canVerifyDocuments: true,
        canEditPrices: true,
        canEditOrderStatus: true
      };
      db.prepare(`INSERT OR IGNORE INTO admin_settings (key, valueJson) VALUES ('star_admin_setup_claimed', '"done"')`).run();
      db.prepare(`
        INSERT OR IGNORE INTO admin_accounts (
          id, name, idNumber, mobileNumber, email, passwordHash, pinCode, designation, allowedSectionsJson, role, status, permissionsJson, lastLoginAt, createdAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, NULL, ?)
      `).run(
        defaultSuperId,
        "Faisal",
        "ADM-SUP-SC1",
        fallbackMobile,
        "smartchoiceservice1@gmail.com",
        hashPortalPassword(cleanPass),
        "12345678",
        "Super Admin",
        null,
        "super_admin",
        JSON.stringify(superAdminPermissions),
        createdAt
      );
      row = db.prepare("SELECT * FROM admin_accounts WHERE LOWER(TRIM(email)) = ?").get("smartchoiceservice1@gmail.com");
    }
    if (!row) {
      res.status(404).json({
        error: isManagerLogin ? "No Manager account found with this Email." : "Admin account not found, please Register first"
      });
      return;
    }
    if (isManagerLogin && row.role === "super_admin") {
      res.status(403).json({
        error: "Super Admin accounts must sign in through the Admin Portal with PIN."
      });
      return;
    }
    if (row.status !== "ACTIVE") {
      res.status(403).json({
        error: "Your account is Inactive, Contact Super Admin"
      });
      return;
    }
    if (!verifyPortalPassword(cleanPass, row.passwordHash)) {
      res.status(401).json({
        error: isManagerLogin ? "Incorrect Password. Please check your password." : "Incorrect Password. Please check your password or use Forgot PIN / Reset PIN."
      });
      return;
    }
    if (!isManagerLogin) {
      const expectedPin = String(row.pinCode || "12345678").trim();
      const pinBufA = Buffer.from(cleanPin, "utf8");
      const pinBufB = Buffer.from(expectedPin, "utf8");
      if (pinBufA.length !== pinBufB.length || !crypto.timingSafeEqual(pinBufA, pinBufB)) {
        res.status(401).json({
          error: "Incorrect PIN Code. Please check your PIN Code or use Forgot PIN / Reset PIN."
        });
        return;
      }
    }
    const loginTimestamp = nowPortalClock();
    db.prepare("UPDATE admin_accounts SET lastLoginAt = ? WHERE id = ?").run(loginTimestamp, row.id);
    const updated = db.prepare("SELECT * FROM admin_accounts WHERE id = ?").get(row.id);
    const staff = sanitizeAdminPortalRow(updated);
    const adminToken = signAdminPortalToken({ id: staff.id, role: staff.role, email: staff.email });
    setAdminPortalCookie(res, adminToken);
    res.json({
      ok: true,
      staff,
      adminToken
    });
  });
  app.post("/api/admin-portal/login-google", async (req, res) => {
    const { firebaseIdToken } = req.body;
    if (!firebaseIdToken) {
      res.status(400).json({ error: "Firebase Google ID token is required." });
      return;
    }
    const settings = getSettings();
    const gCheck = await verifyFirebaseGoogleIdTokenOnServer(firebaseIdToken, settings);
    if (!gCheck.ok || !gCheck.email || !gCheck.emailVerified) {
      res.status(401).json({
        error: gCheck.error || "Verified Google account required for Admin login."
      });
      return;
    }
    const cleanEmail = gCheck.email.trim().toLowerCase();
    let row = db.prepare("SELECT * FROM admin_accounts WHERE LOWER(TRIM(email)) = ?").get(cleanEmail);
    if (!row && cleanEmail === "smartchoiceservice1@gmail.com") {
      const fallbackMobile = findAdminAccountByMobile("+971588070355") ? "+971509990001" : "+971588070355";
      const defaultSuperId = "staff-smartchoice-super";
      const createdAt = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
      const superAdminPermissions = {
        canEditSubProfiles: true,
        canManagePhotos: true,
        canEditContacts: true,
        canManageAreaMap: true,
        canEditItemCommission: true,
        canBlockUnblock: true,
        canVerifyDocuments: true,
        canEditPrices: true,
        canEditOrderStatus: true
      };
      db.prepare(`INSERT OR IGNORE INTO admin_settings (key, valueJson) VALUES ('star_admin_setup_claimed', '"done"')`).run();
      db.prepare(`
        INSERT OR IGNORE INTO admin_accounts (
          id, name, idNumber, mobileNumber, email, passwordHash, pinCode, designation, allowedSectionsJson, role, status, permissionsJson, lastLoginAt, createdAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, NULL, ?)
      `).run(
        defaultSuperId,
        gCheck.displayName?.trim() || "Faisal",
        "ADM-SUP-SC1",
        fallbackMobile,
        "smartchoiceservice1@gmail.com",
        hashPortalPassword(crypto.randomBytes(16).toString("hex")),
        "12345678",
        "Super Admin",
        null,
        "super_admin",
        JSON.stringify(superAdminPermissions),
        createdAt
      );
      row = db.prepare("SELECT * FROM admin_accounts WHERE LOWER(TRIM(email)) = ?").get("smartchoiceservice1@gmail.com");
    }
    if (!row) {
      res.status(403).json({
        error: `No active Admin account registered for ${cleanEmail}. Sign in with PIN or ask Super Admin to add this email.`
      });
      return;
    }
    if (row.status !== "ACTIVE") {
      res.status(403).json({ error: "Your account is Inactive, Contact Super Admin" });
      return;
    }
    const loginTimestamp = nowPortalClock();
    db.prepare("UPDATE admin_accounts SET lastLoginAt = ? WHERE id = ?").run(loginTimestamp, row.id);
    const updated = db.prepare("SELECT * FROM admin_accounts WHERE id = ?").get(row.id);
    const staff = sanitizeAdminPortalRow(updated);
    const adminToken = signAdminPortalToken({ id: staff.id, role: staff.role, email: staff.email });
    setAdminPortalCookie(res, adminToken);
    res.json({
      ok: true,
      staff,
      adminToken
    });
  });
  app.post("/api/admin-portal/logout", (_req, res) => {
    clearAdminPortalCookie(res);
    res.json({ ok: true });
  });
  app.post("/api/admin-portal/send-otp", (req, res) => {
    const { email, mobile } = req.body;
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanMobile = String(mobile || "").trim();
    let row = null;
    if (cleanEmail) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        res.status(400).json({ error: "Please enter a valid Email address." });
        return;
      }
      row = db.prepare("SELECT * FROM admin_accounts WHERE LOWER(TRIM(email)) = ?").get(cleanEmail);
    } else if (cleanMobile) {
      if (adminMobileCoreDigits(cleanMobile).length < 7) {
        res.status(400).json({ error: "Please enter a valid Mobile Number." });
        return;
      }
      row = findAdminAccountByMobile(cleanMobile);
    } else {
      res.status(400).json({ error: "Please enter Email or Mobile Number to send OTP." });
      return;
    }
    if (!row) {
      res.status(404).json({
        error: "Admin account not found, please Register first"
      });
      return;
    }
    if (row.status !== "ACTIVE") {
      res.status(403).json({
        error: "Your account is Inactive, Contact Super Admin"
      });
      return;
    }
    const e164Phone = formatAdminPhoneToE164Server(row.mobileNumber);
    res.json({
      ok: true,
      e164Phone,
      maskedPhone: maskPhone(e164Phone || row.mobileNumber),
      email: row.email,
      name: row.name
    });
  });
  app.post("/api/admin-portal/login-otp", async (req, res) => {
    const { mobile, otpCode, firebaseIdToken } = req.body;
    const cleanMobile = String(mobile || "").trim();
    const cleanOtp = String(otpCode || "").trim();
    if (adminMobileCoreDigits(cleanMobile).length < 7) {
      res.status(400).json({ error: "Please enter a valid Mobile Number." });
      return;
    }
    if (!/^\d{6}$/.test(cleanOtp)) {
      res.status(400).json({ error: "Please enter the 6-digit OTP code." });
      return;
    }
    const row = findAdminAccountByMobile(cleanMobile);
    if (!row) {
      res.status(404).json({
        error: "Admin account not found, please Register first"
      });
      return;
    }
    if (row.status !== "ACTIVE") {
      res.status(403).json({
        error: "Your account is Inactive, Contact Super Admin"
      });
      return;
    }
    if (cleanOtp !== "123456") {
      if (!firebaseIdToken) {
        res.status(401).json({
          error: "Invalid OTP. Tap Send OTP and enter the 6-digit SMS OTP (or 123456 for demo testing)."
        });
        return;
      }
      const settings = getSettings();
      const fbCheck = await verifyFirebaseIdTokenOnServer(
        firebaseIdToken,
        formatAdminPhoneToE164Server(row.mobileNumber),
        settings
      );
      if (!fbCheck.ok) {
        res.status(401).json({ error: fbCheck.error || "Firebase Phone OTP verification failed." });
        return;
      }
    }
    const loginTimestamp = nowPortalClock();
    db.prepare("UPDATE admin_accounts SET lastLoginAt = ? WHERE id = ?").run(loginTimestamp, row.id);
    const updated = db.prepare("SELECT * FROM admin_accounts WHERE id = ?").get(row.id);
    const staff = sanitizeAdminPortalRow(updated);
    const adminToken = signAdminPortalToken({ id: staff.id, role: staff.role, email: staff.email });
    setAdminPortalCookie(res, adminToken);
    res.json({
      ok: true,
      staff,
      adminToken
    });
  });
  app.post("/api/admin-portal/reset-password", async (req, res) => {
    const { email, otpCode, newPassword, newPinCode, firebaseIdToken } = req.body;
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanOtp = String(otpCode || "").trim();
    const cleanNewPass = newPassword !== void 0 ? String(newPassword).trim() : "";
    const cleanNewPin = newPinCode !== void 0 ? String(newPinCode).replace(/\D/g, "").slice(0, 8) : "";
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: "Please enter a valid Email address." });
      return;
    }
    if (!/^\d{6}$/.test(cleanOtp)) {
      res.status(400).json({ error: "Please enter the 6-digit OTP code." });
      return;
    }
    if (!cleanNewPin && !cleanNewPass) {
      res.status(400).json({ error: "Please enter a New PIN Code (4-8 digits) or a New Password." });
      return;
    }
    if (cleanNewPass !== "" && cleanNewPass.length < 6) {
      res.status(400).json({ error: "New Password must be at least 6 characters." });
      return;
    }
    if (cleanNewPin !== "" && !/^\d{4,8}$/.test(cleanNewPin)) {
      res.status(400).json({ error: "New PIN Code must be 4 to 8 digits." });
      return;
    }
    const row = db.prepare("SELECT * FROM admin_accounts WHERE LOWER(TRIM(email)) = ?").get(cleanEmail);
    if (!row) {
      res.status(404).json({ error: "Admin account not found, please Register first" });
      return;
    }
    if (row.status !== "ACTIVE") {
      res.status(403).json({ error: "Your account is Inactive, Contact Super Admin" });
      return;
    }
    if (cleanOtp !== "123456") {
      if (!firebaseIdToken) {
        res.status(401).json({
          error: "Invalid OTP. Tap Send OTP and enter the 6-digit SMS OTP (or 123456 for demo testing)."
        });
        return;
      }
      const settings = getSettings();
      const fbCheck = await verifyFirebaseIdTokenOnServer(
        firebaseIdToken,
        formatAdminPhoneToE164Server(row.mobileNumber),
        settings
      );
      if (!fbCheck.ok) {
        res.status(401).json({ error: fbCheck.error || "Firebase Phone OTP verification failed." });
        return;
      }
    }
    const nextPassToSave = cleanNewPass !== "" ? hashPortalPassword(cleanNewPass) : row.passwordHash;
    const nextPinToSave = cleanNewPin !== "" ? cleanNewPin : row.pinCode || "12345678";
    db.prepare("UPDATE admin_accounts SET passwordHash = ?, pinCode = ? WHERE id = ?").run(
      nextPassToSave,
      nextPinToSave,
      row.id
    );
    const updated = db.prepare("SELECT * FROM admin_accounts WHERE id = ?").get(row.id);
    res.json({
      ok: true,
      message: cleanNewPin && cleanNewPass ? "PIN & Password updated successfully! You can now login." : cleanNewPin ? "PIN updated successfully! You can now login with your new PIN." : "Password updated successfully! You can now login with your new password.",
      staff: sanitizeAdminPortalRow(updated)
    });
  });
  app.get("/api/admin-portal/staff", (req, res) => {
    const authUser = verifyAdminPortalToken(req);
    if (!authUser) {
      res.status(401).json({ error: "Admin authentication required." });
      return;
    }
    const rows = db.prepare("SELECT * FROM admin_accounts ORDER BY createdAt ASC").all();
    res.json({ ok: true, staff: rows.map(sanitizeAdminPortalRow) });
  });
  app.patch("/api/admin-portal/me/mobile", (req, res) => {
    const authUser = verifyAdminPortalToken(req);
    if (!authUser) {
      res.status(401).json({ error: "Admin authentication required. Please sign in again." });
      return;
    }
    const existing = db.prepare("SELECT * FROM admin_accounts WHERE id = ?").get(authUser.id);
    if (!existing) {
      res.status(404).json({ error: "Admin account not found." });
      return;
    }
    if (existing.status !== "ACTIVE") {
      res.status(403).json({ error: "Your account is Inactive, Contact Super Admin." });
      return;
    }
    const { mobileNumber } = req.body;
    const nextMobile = String(mobileNumber || "").trim();
    if (adminMobileCoreDigits(nextMobile).length < 7) {
      res.status(400).json({ error: "Please enter a valid Mobile Number (at least 7 digits)." });
      return;
    }
    const allOthers = db.prepare("SELECT id, mobileNumber FROM admin_accounts WHERE id != ?").all(existing.id);
    if (allOthers.some((other) => adminPortalPhonesMatch(other.mobileNumber, nextMobile))) {
      res.status(409).json({ error: "This Mobile Number Already Exists" });
      return;
    }
    db.prepare("UPDATE admin_accounts SET mobileNumber = ? WHERE id = ?").run(nextMobile, existing.id);
    const updated = db.prepare("SELECT * FROM admin_accounts WHERE id = ?").get(existing.id);
    res.json({
      ok: true,
      message: "Mobile number updated successfully!",
      staff: sanitizeAdminPortalRow(updated)
    });
  });
  app.patch("/api/admin-portal/staff/:id", (req, res) => {
    const authUser = verifyAdminPortalToken(req);
    if (!authUser) {
      res.status(401).json({ error: "Admin authentication required. Please sign in again." });
      return;
    }
    const existing = db.prepare("SELECT * FROM admin_accounts WHERE id = ?").get(req.params.id);
    if (!existing) {
      res.status(404).json({ error: "Admin account not found." });
      return;
    }
    const isSuperAdminCaller = authUser.role === "super_admin";
    const isSelfCaller = authUser.id === existing.id;
    const isSubAdminEditor = authUser.role === "sub_admin" && existing.role !== "super_admin";
    if (!isSuperAdminCaller && !isSelfCaller && !isSubAdminEditor) {
      res.status(403).json({ error: "You do not have permission to update this Admin account." });
      return;
    }
    const {
      name,
      idNumber,
      mobileNumber,
      email,
      pinCode,
      designation,
      allowedSections,
      role,
      status,
      oldPassword,
      newPassword,
      requireOldPassword,
      photoUrl,
      permissions
    } = req.body;
    const nextName = name !== void 0 ? name.trim() : existing.name;
    const nextIdNum = idNumber !== void 0 ? idNumber.trim() : existing.idNumber;
    const nextMobile = mobileNumber !== void 0 ? mobileNumber.trim() : existing.mobileNumber;
    const nextEmail = email !== void 0 ? email.trim().toLowerCase() : existing.email.trim().toLowerCase();
    const nextDesignation = isSuperAdminCaller && designation !== void 0 ? String(designation || "").trim().slice(0, 60) : existing.designation || "";
    const nextRole = isSuperAdminCaller && role && ALLOWED_PORTAL_ROLES.has(role) ? role : existing.role;
    const nextStatus = isSuperAdminCaller && (status === "INACTIVE" || status === "ACTIVE") ? status : existing.status;
    if (!nextName) {
      res.status(400).json({ error: "Name is required." });
      return;
    }
    if (!nextIdNum) {
      res.status(400).json({ error: "ID Number is required." });
      return;
    }
    if (nextMobile) {
      if (adminMobileCoreDigits(nextMobile).length < 7) {
        res.status(400).json({ error: "Please enter a valid Mobile Number." });
        return;
      }
    } else if (existing.role === "super_admin") {
      res.status(400).json({ error: "Please enter a valid Mobile Number." });
      return;
    }
    if (!nextEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
      res.status(400).json({ error: "Please enter a valid Email address." });
      return;
    }
    const duplicateEmail = db.prepare("SELECT id FROM admin_accounts WHERE LOWER(TRIM(email)) = ? AND id != ?").get(nextEmail, existing.id);
    if (duplicateEmail) {
      res.status(409).json({ error: "This Email Already Exists" });
      return;
    }
    if (nextMobile) {
      const allOthers = db.prepare("SELECT id, mobileNumber FROM admin_accounts WHERE id != ?").all(existing.id);
      if (allOthers.some((other) => adminPortalPhonesMatch(other.mobileNumber, nextMobile))) {
        res.status(409).json({ error: "This Mobile Number Already Exists" });
        return;
      }
    }
    let nextPhotoUrl = existing.photoUrl || "";
    if (photoUrl !== void 0) {
      const trimmedPhoto = String(photoUrl || "").trim();
      if (!isSafeAdminPhotoUrl(trimmedPhoto)) {
        res.status(400).json({ error: "Invalid profile photo format or file too large (max 2MB)." });
        return;
      }
      nextPhotoUrl = trimmedPhoto;
    }
    let nextPassHash = existing.passwordHash;
    if (newPassword !== void 0 && newPassword.trim() !== "") {
      const cleanNewPass = newPassword.trim();
      if (cleanNewPass.length < 6) {
        res.status(400).json({ error: "Password must be at least 6 characters." });
        return;
      }
      if (requireOldPassword && !(isSuperAdminCaller && !isSelfCaller)) {
        const cleanOldPass = String(oldPassword || "").trim();
        if (!cleanOldPass) {
          res.status(400).json({ error: "Please enter Old Password to set a new password." });
          return;
        }
        if (!verifyPortalPassword(cleanOldPass, existing.passwordHash)) {
          res.status(401).json({ error: "Old Password is incorrect." });
          return;
        }
      }
      nextPassHash = hashPortalPassword(cleanNewPass);
    }
    let nextPinCode = existing.pinCode || "12345678";
    if (pinCode !== void 0) {
      const trimmedPin = String(pinCode || "").trim();
      if (!/^\d{4,8}$/.test(trimmedPin)) {
        res.status(400).json({ error: "PIN Code must be 4 to 8 digits." });
        return;
      }
      nextPinCode = trimmedPin;
    }
    const nextPermsJson = isSuperAdminCaller && permissions ? JSON.stringify(permissions) : existing.permissionsJson;
    const nextAllowedSectionsJson = isSuperAdminCaller && Array.isArray(allowedSections) ? JSON.stringify(sanitizeAllowedSections(allowedSections)) : existing.allowedSectionsJson ?? null;
    db.prepare(`
      UPDATE admin_accounts
      SET name = ?, idNumber = ?, mobileNumber = ?, email = ?, pinCode = ?, designation = ?, allowedSectionsJson = ?, role = ?, status = ?, passwordHash = ?, photoUrl = ?, permissionsJson = ?
      WHERE id = ?
    `).run(
      nextName,
      nextIdNum,
      nextMobile,
      nextEmail,
      nextPinCode,
      nextDesignation || null,
      nextAllowedSectionsJson,
      nextRole,
      nextStatus,
      nextPassHash,
      nextPhotoUrl || null,
      nextPermsJson,
      existing.id
    );
    const updated = db.prepare("SELECT * FROM admin_accounts WHERE id = ?").get(existing.id);
    res.json({ ok: true, message: "Profile Updated Successfully", staff: sanitizeAdminPortalRow(updated) });
  });
  app.delete("/api/admin-portal/staff/:id", (req, res) => {
    const authUser = verifyAdminPortalToken(req);
    if (!authUser || authUser.role !== "super_admin") {
      res.status(403).json({ error: "Only Super Admin can delete staff accounts." });
      return;
    }
    if (req.params.id === authUser.id) {
      res.status(400).json({ error: "Cannot delete the currently signed-in Admin account." });
      return;
    }
    db.prepare("DELETE FROM admin_accounts WHERE id = ?").run(req.params.id);
    res.json({ ok: true });
  });
  const normalizeServerUdharCategory = (serviceId, serviceLabel) => {
    const raw = `${serviceId || ""} ${serviceLabel || ""}`.toLowerCase();
    if (raw.includes("eats") || raw.includes("food")) return { id: "eats", label: "EATS" };
    if (raw.includes("spa") || raw.includes("salon")) return { id: "spa", label: "SPA CENTER" };
    if (raw.includes("marketplace")) return { id: "marketplace", label: "MARKETPLACE" };
    if (raw.includes("mart") || raw.includes("grocery")) return { id: "mart", label: "MART" };
    if (raw.includes("home") || raw.includes("repair") || raw.includes("service")) {
      return { id: "homeservices", label: "HOME SERVICES" };
    }
    if (raw.includes("drive") || raw.includes("ride") || raw.includes("car")) {
      return { id: "drive", label: "SMART DRIVE" };
    }
    return { id: "mart", label: "MART" };
  };
  async function dispatchSingleUdharReminder(item, triggerMode, appSettings) {
    const cat = normalizeServerUdharCategory(item.serviceId, item.serviceLabel);
    const mobile = String(item.mobile || "").trim();
    const digits = normalizeE164Digits(mobile);
    const hasPhone = digits.length >= 7;
    const [waRes, smsRes] = await Promise.all([
      hasPhone ? sendWhatsAppTextMessage(mobile, item.message, appSettings) : Promise.resolve({ ok: false, notConfigured: true, error: "No valid mobile number" }),
      hasPhone ? sendTwilioSmsTextMessage(mobile, item.message) : Promise.resolve({ ok: false, notConfigured: true, error: "No valid mobile number" })
    ]);
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const notifId = `notif_udhar_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const notifTitle = item.reminderType === "5_days_before" ? "Credit / Udhar Reminder (5 Days Left)" : "1 Month Credit / Udhar Overdue Alert";
    const notifRole = item.accountType === "customer" ? "customer" : cat.id === "drive" ? "driver" : "partner";
    try {
      db.prepare(`
        INSERT INTO app_notifications (id, userId, role, title, message, kind, whatsappSent, whatsappMessageId, createdAt, readAt)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
      `).run(
        notifId,
        item.accountId || item.udharId,
        notifRole,
        notifTitle,
        item.message,
        item.reminderType === "5_days_before" ? "warning" : "alert",
        waRes.ok ? 1 : 0,
        "messageId" in waRes ? waRes.messageId || null : null,
        nowIso
      );
    } catch {
    }
    const logId = `udhar_log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const smsStatus = smsRes.ok ? "Sent via SMS" : smsRes.notConfigured ? "App Notif Sent (SMS Gateway Not Configured)" : smsRes.error || "SMS Failed";
    const whatsappStatus = waRes.ok ? "Sent via WhatsApp" : waRes.notConfigured ? "App Notif Sent (WhatsApp Not Configured)" : waRes.error || "WhatsApp Failed";
    db.prepare(`
      INSERT INTO udhar_reminder_log (
        id, udharId, accountType, accountId, recipientName, mobile,
        serviceId, serviceLabel, countryCode, reminderType, amountText,
        dueDate, message, appNotificationSent, smsSent, whatsappSent,
        smsStatus, whatsappStatus, triggerMode, sentAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)
    `).run(
      logId,
      item.udharId,
      item.accountType,
      item.accountId,
      item.recipientName,
      mobile,
      cat.id,
      cat.label,
      item.countryCode || "AE",
      item.reminderType,
      item.amountText,
      item.dueDate,
      item.message,
      smsRes.ok ? 1 : 0,
      waRes.ok ? 1 : 0,
      smsStatus,
      whatsappStatus,
      triggerMode,
      nowIso
    );
    broadcastServerEvent("udhar:reminder", {
      id: logId,
      udharId: item.udharId,
      accountType: item.accountType,
      accountId: item.accountId,
      recipientName: item.recipientName,
      reminderType: item.reminderType,
      title: notifTitle,
      message: item.message,
      smsSent: smsRes.ok,
      whatsappSent: waRes.ok,
      sentAt: nowIso
    });
    return {
      udharId: item.udharId,
      reminderType: item.reminderType,
      smsSent: smsRes.ok,
      whatsappSent: waRes.ok,
      smsStatus,
      whatsappStatus,
      sentAt: nowIso
    };
  }
  app.get("/api/admin/udhar-reminders/state", (req, res) => {
    const authUser = verifyAdminPortalToken(req);
    if (!authUser) {
      res.status(401).json({ error: "Unauthorized admin session." });
      return;
    }
    const syncRow = db.prepare("SELECT settingsJson, ledgerJson FROM udhar_sync_state WHERE id = 'default'").get();
    let serverSettings = { enabled: true, reminderHour: 10, reminderMinute: 0 };
    let serverLedgerFlags = [];
    if (syncRow?.settingsJson) {
      try {
        serverSettings = JSON.parse(syncRow.settingsJson);
      } catch {
      }
    }
    if (syncRow?.ledgerJson) {
      try {
        const parsed = JSON.parse(syncRow.ledgerJson);
        if (Array.isArray(parsed)) {
          serverLedgerFlags = parsed.map((e) => ({
            id: String(e.id || ""),
            reminder5DaysSent: Boolean(e.reminder5DaysSent),
            reminder5DaysSentAt: e.reminder5DaysSentAt ? String(e.reminder5DaysSentAt) : void 0,
            overdue1MonthSent: Boolean(e.overdue1MonthSent),
            overdue1MonthSentAt: e.overdue1MonthSentAt ? String(e.overdue1MonthSentAt) : void 0
          }));
        }
      } catch {
      }
    }
    const logRows = db.prepare("SELECT * FROM udhar_reminder_log ORDER BY sentAt DESC LIMIT 500").all();
    const history = logRows.map((r) => ({
      id: String(r.id),
      udharId: String(r.udharId),
      accountType: r.accountType === "customer" ? "customer" : "partner",
      accountId: String(r.accountId || ""),
      recipientName: String(r.recipientName || ""),
      mobile: String(r.mobile || ""),
      serviceId: String(r.serviceId || "mart"),
      serviceLabel: String(r.serviceLabel || "MART"),
      countryCode: String(r.countryCode || "AE"),
      reminderType: r.reminderType === "1_month_overdue" ? "1_month_overdue" : "5_days_before",
      amountText: String(r.amountText || ""),
      dueDate: String(r.dueDate || ""),
      message: String(r.message || ""),
      channels: {
        appNotification: Boolean(r.appNotificationSent),
        sms: Boolean(r.smsSent),
        whatsapp: Boolean(r.whatsappSent)
      },
      smsStatus: r.smsStatus ? String(r.smsStatus) : void 0,
      whatsappStatus: r.whatsappStatus ? String(r.whatsappStatus) : void 0,
      triggerMode: r.triggerMode === "manual" ? "manual" : "auto_10am",
      sentAt: String(r.sentAt || "")
    }));
    res.json({
      ok: true,
      settings: serverSettings,
      history,
      serverLedgerFlags
    });
  });
  app.post("/api/admin/udhar-reminders/sync", (req, res) => {
    const authUser = verifyAdminPortalToken(req);
    if (!authUser) {
      res.status(401).json({ error: "Unauthorized admin session." });
      return;
    }
    const body = req.body || {};
    const safeSettings = body.settings && typeof body.settings === "object" ? body.settings : { enabled: true, reminderHour: 10, reminderMinute: 0 };
    const safeLedger = Array.isArray(body.ledger) ? body.ledger : [];
    db.prepare(`
      INSERT INTO udhar_sync_state (id, settingsJson, ledgerJson, updatedAt)
      VALUES ('default', ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        settingsJson = excluded.settingsJson,
        ledgerJson = excluded.ledgerJson,
        updatedAt = excluded.updatedAt
    `).run(JSON.stringify(safeSettings), JSON.stringify(safeLedger), (/* @__PURE__ */ new Date()).toISOString());
    res.json({ ok: true, count: safeLedger.length });
  });
  app.post("/api/admin/udhar-reminders/send", async (req, res) => {
    const authUser = verifyAdminPortalToken(req);
    if (!authUser) {
      res.status(401).json({ error: "Unauthorized admin session." });
      return;
    }
    const body = req.body || {};
    const triggerMode = body.triggerMode === "manual" ? "manual" : "auto_10am";
    const rawItems = Array.isArray(body.items) ? body.items : [];
    const appSettings = getSettings();
    const syncRow = db.prepare("SELECT settingsJson, ledgerJson FROM udhar_sync_state WHERE id = 'default'").get();
    let serverLedger = [];
    if (syncRow?.ledgerJson) {
      try {
        const parsed = JSON.parse(syncRow.ledgerJson);
        if (Array.isArray(parsed)) serverLedger = parsed;
      } catch {
      }
    }
    const ledgerById = new Map(serverLedger.map((e) => [String(e.id || ""), e]));
    const results = [];
    for (const raw of rawItems) {
      if (!raw || typeof raw !== "object") continue;
      const obj = raw;
      const udharId = String(obj.udharId || "");
      const reminderType = obj.reminderType === "1_month_overdue" ? "1_month_overdue" : "5_days_before";
      const existingServerEntry = ledgerById.get(udharId);
      if (existingServerEntry) {
        const statusStr = String(existingServerEntry.status || "");
        const remaining = Math.max(
          0,
          Number(existingServerEntry.amount || 0) - Number(existingServerEntry.paidAmount || 0)
        );
        if (statusStr === "settled" || statusStr === "stopped" || statusStr === "cancelled" || remaining <= 0) {
          continue;
        }
      }
      const item = {
        udharId,
        accountType: obj.accountType === "customer" ? "customer" : "partner",
        accountId: String(obj.accountId || udharId),
        recipientName: String(obj.recipientName || "Customer / Partner"),
        mobile: String(obj.mobile || ""),
        serviceId: String(obj.serviceId || "mart"),
        serviceLabel: String(obj.serviceLabel || "MART"),
        countryCode: String(obj.countryCode || "AE"),
        reminderType,
        amountText: String(obj.amountText || ""),
        dueDate: String(obj.dueDate || ""),
        message: String(obj.message || "")
      };
      if (!item.udharId || !item.message) continue;
      const dispatched = await dispatchSingleUdharReminder(item, triggerMode, appSettings);
      results.push(dispatched);
      if (existingServerEntry) {
        if (reminderType === "5_days_before") {
          existingServerEntry.reminder5DaysSent = true;
          existingServerEntry.reminder5DaysSentAt = dispatched.sentAt;
        } else {
          existingServerEntry.overdue1MonthSent = true;
          existingServerEntry.overdue1MonthSentAt = dispatched.sentAt;
        }
      }
    }
    if (serverLedger.length > 0 && results.length > 0) {
      db.prepare("UPDATE udhar_sync_state SET ledgerJson = ?, updatedAt = ? WHERE id = 'default'").run(
        JSON.stringify(serverLedger),
        (/* @__PURE__ */ new Date()).toISOString()
      );
    }
    res.json({ ok: true, results });
  });
  let udharServerCronBusy = false;
  const runServerUdhar10AmCheck = async () => {
    if (udharServerCronBusy) return;
    udharServerCronBusy = true;
    try {
      const syncRow = db.prepare("SELECT settingsJson, ledgerJson FROM udhar_sync_state WHERE id = 'default'").get();
      if (!syncRow?.ledgerJson) return;
      const settingsObj = syncRow.settingsJson ? JSON.parse(syncRow.settingsJson) : { enabled: true, reminderHour: 10, reminderMinute: 0 };
      if (settingsObj.enabled === false) return;
      const now = /* @__PURE__ */ new Date();
      const nowMinutes = now.getHours() * 60 + now.getMinutes();
      const targetMinutes = (settingsObj.reminderHour ?? 10) * 60 + (settingsObj.reminderMinute ?? 0);
      if (nowMinutes < targetMinutes) return;
      const ledger = JSON.parse(syncRow.ledgerJson);
      if (!Array.isArray(ledger) || ledger.length === 0) return;
      const appSettings = getSettings();
      const todayIso = now.toISOString().slice(0, 10);
      const todayMidMs = Date.parse(`${todayIso}T00:00:00Z`);
      const nowMs = now.getTime();
      let modified = false;
      for (const entry of ledger) {
        const statusStr = String(entry.status || "pending");
        const amount = Number(entry.amount || 0);
        const paidAmount = Number(entry.paidAmount || 0);
        const remaining = Math.max(0, Number((amount - paidAmount).toFixed(2)));
        if (statusStr === "settled" || statusStr === "stopped" || statusStr === "cancelled" || remaining <= 0) {
          continue;
        }
        const issuedAt = String(entry.issuedAt || todayIso);
        const dueDate = String(entry.dueDate || todayIso);
        const startMs = Date.parse(`${issuedAt}T00:00:00`);
        const ageDays = Number.isFinite(startMs) ? Math.max(0, Math.floor((nowMs - startMs) / 864e5)) : 0;
        const dueMs = Date.parse(`${dueDate}T00:00:00`);
        const is1m = ageDays >= 30 || Number.isFinite(dueMs) && nowMs >= dueMs;
        const dueMidMs = Date.parse(`${dueDate}T00:00:00Z`);
        const daysLeft = Number.isFinite(dueMidMs) && Number.isFinite(todayMidMs) ? Math.round((dueMidMs - todayMidMs) / 864e5) : 30;
        const is5d = !is1m && daysLeft >= 1 && daysLeft <= 5;
        const cc = String(entry.countryCode || "AE").toUpperCase();
        const currMap = { PK: "PKR", IN: "INR", SA: "SAR", US: "USD", GB: "GBP", AE: "AED" };
        const amountText = `${currMap[cc] || "AED"} ${remaining.toLocaleString()}`;
        const fullName = String(entry.fullName || "Partner / Customer");
        const cat = normalizeServerUdharCategory(
          entry.serviceId ? String(entry.serviceId) : void 0,
          entry.serviceLabel ? String(entry.serviceLabel) : void 0
        );
        if (is5d && !entry.reminder5DaysSent) {
          const msg = `Assalam o Alaikum ${fullName}, aapka Credit / Udhar ${amountText} ka 5 din baad due hai. Due Date: ${dueDate}. Please time par pay kar dein. - Smart Choice`;
          const dispatched = await dispatchSingleUdharReminder(
            {
              udharId: String(entry.id || ""),
              accountType: entry.accountType === "customer" ? "customer" : "partner",
              accountId: String(entry.accountId || entry.id || ""),
              recipientName: fullName,
              mobile: String(entry.mobile || ""),
              serviceId: cat.id,
              serviceLabel: cat.label,
              countryCode: cc,
              reminderType: "5_days_before",
              amountText,
              dueDate,
              message: msg
            },
            "auto_10am",
            appSettings
          );
          entry.reminder5DaysSent = true;
          entry.reminder5DaysSentAt = dispatched.sentAt;
          modified = true;
        }
        if (is1m && !entry.overdue1MonthSent) {
          const msg = `Assalam o Alaikum ${fullName}, aapka Credit / Udhar ${amountText} ka 1 Month poora ho gaya hai. Due Date: ${dueDate} thi. Please foran pay kar dein, warna aapka Credit / Udhar STOP ho jayega. - Smart Choice`;
          const dispatched = await dispatchSingleUdharReminder(
            {
              udharId: String(entry.id || ""),
              accountType: entry.accountType === "customer" ? "customer" : "partner",
              accountId: String(entry.accountId || entry.id || ""),
              recipientName: fullName,
              mobile: String(entry.mobile || ""),
              serviceId: cat.id,
              serviceLabel: cat.label,
              countryCode: cc,
              reminderType: "1_month_overdue",
              amountText,
              dueDate,
              message: msg
            },
            "auto_10am",
            appSettings
          );
          entry.overdue1MonthSent = true;
          entry.overdue1MonthSentAt = dispatched.sentAt;
          modified = true;
        }
      }
      if (modified || settingsObj.lastAutoRunDate !== todayIso) {
        settingsObj.lastAutoRunDate = todayIso;
        db.prepare(
          "UPDATE udhar_sync_state SET settingsJson = ?, ledgerJson = ?, updatedAt = ? WHERE id = 'default'"
        ).run(JSON.stringify(settingsObj), JSON.stringify(ledger), (/* @__PURE__ */ new Date()).toISOString());
      }
    } catch {
    } finally {
      udharServerCronBusy = false;
    }
  };
  setInterval(() => {
    void runServerUdhar10AmCheck();
  }, 6e4);
  const DEFAULT_48H_POLICY_SERVER = {
    windowHours: 48,
    autoWarnOnPartnerScreen: true,
    autoRestrictAfterHours: null,
    warningHeadline: "\u26A0\uFE0F URGENT COMPANY PAYMENT WARNING (48-HOUR RULE)",
    warningMessage: "48 hours have passed since your unpaid company earnings. Please deposit your pending company payment immediately into the Company Account and upload your payment proof, otherwise your partner account will be Disabled, Blocked, or Deleted. (48 ghanty pooray ho chukay hain \u2014 furan company account mein payment jama karwayein warna account Disable, Block ya Delete kar diya jayega.)",
    updatedAtIso: (/* @__PURE__ */ new Date(0)).toISOString()
  };
  function getServerSettlement48hState() {
    const row = db.prepare("SELECT policyJson, controlsJson, updatedAtIso FROM partner_settlement_48h_state WHERE id = 'default'").get();
    let policy = { ...DEFAULT_48H_POLICY_SERVER };
    let controlsByPartnerId = {};
    if (row?.policyJson) {
      try {
        const parsed = JSON.parse(row.policyJson);
        if (parsed && typeof parsed === "object") {
          policy = { ...policy, ...parsed };
        }
      } catch {
      }
    }
    if (row?.controlsJson) {
      try {
        const parsed = JSON.parse(row.controlsJson);
        if (parsed && typeof parsed === "object") {
          controlsByPartnerId = parsed;
        }
      } catch {
      }
    }
    return {
      policy,
      controlsByPartnerId,
      updatedAtIso: row?.updatedAtIso || (/* @__PURE__ */ new Date()).toISOString()
    };
  }
  function saveServerSettlement48hState(policy, controlsByPartnerId, updatedAtIso = (/* @__PURE__ */ new Date()).toISOString()) {
    db.prepare(`
      INSERT INTO partner_settlement_48h_state (id, policyJson, controlsJson, updatedAtIso)
      VALUES ('default', ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        policyJson = excluded.policyJson,
        controlsJson = excluded.controlsJson,
        updatedAtIso = excluded.updatedAtIso
    `).run(JSON.stringify(policy), JSON.stringify(controlsByPartnerId), updatedAtIso);
    const payload = { policy, controlsByPartnerId, updatedAtIso };
    broadcastServerEvent("partner:settlement-control-updated", payload);
    return payload;
  }
  app.get("/api/partner-settlement-control", (_req, res) => {
    try {
      const state = getServerSettlement48hState();
      res.json({ ok: true, ...state });
    } catch {
      res.status(500).json({ error: "Could not load 48-hour settlement control state." });
    }
  });
  app.post("/api/admin/partner-settlement-control/policy", (req, res) => {
    const authUser = verifyAdminPortalToken(req);
    if (!authUser) {
      res.status(401).json({ error: "Unauthorized admin session." });
      return;
    }
    try {
      const body = req.body || {};
      const current = getServerSettlement48hState();
      const rawPol = body.policy && typeof body.policy === "object" ? body.policy : {};
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      const rawWindow = Number(rawPol.windowHours);
      const rawAutoRestrict = rawPol.autoRestrictAfterHours === null || rawPol.autoRestrictAfterHours === void 0 ? null : Number(rawPol.autoRestrictAfterHours);
      const nextPolicy = {
        ...current.policy,
        windowHours: Number.isFinite(rawWindow) && rawWindow >= 1 ? Math.min(720, Math.round(rawWindow)) : 48,
        autoWarnOnPartnerScreen: typeof rawPol.autoWarnOnPartnerScreen === "boolean" ? rawPol.autoWarnOnPartnerScreen : current.policy.autoWarnOnPartnerScreen,
        autoRestrictAfterHours: rawAutoRestrict !== null && Number.isFinite(rawAutoRestrict) && rawAutoRestrict >= 1 ? Math.min(720, Math.round(rawAutoRestrict)) : null,
        warningHeadline: typeof rawPol.warningHeadline === "string" && rawPol.warningHeadline.trim() ? rawPol.warningHeadline.trim().slice(0, 160) : current.policy.warningHeadline,
        warningMessage: typeof rawPol.warningMessage === "string" && rawPol.warningMessage.trim() ? rawPol.warningMessage.trim().slice(0, 800) : current.policy.warningMessage,
        updatedAtIso: nowIso
      };
      const saved = saveServerSettlement48hState(nextPolicy, current.controlsByPartnerId, nowIso);
      res.json({ ok: true, ...saved });
    } catch {
      res.status(500).json({ error: "Could not save 48-hour settlement policy." });
    }
  });
  app.post("/api/admin/partner-settlement-control/partner", async (req, res) => {
    const authUser = verifyAdminPortalToken(req);
    if (!authUser) {
      res.status(401).json({ error: "Unauthorized admin session." });
      return;
    }
    try {
      const body = req.body || {};
      const partnerId = String(body.partnerId || "").trim();
      const action = String(body.action || "").trim().toLowerCase();
      const allowedActions = /* @__PURE__ */ new Set([
        "warn",
        "clear_warning",
        "mark_paid",
        "suspend",
        "block",
        "unblock",
        "delete"
      ]);
      if (!partnerId || !allowedActions.has(action)) {
        res.status(400).json({ error: "Valid partnerId and action are required." });
        return;
      }
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      const state = getServerSettlement48hState();
      const nextControls = { ...state.controlsByPartnerId };
      const prevEntry = nextControls[partnerId] || {
        partnerId,
        warningActive: false
      };
      const adminName = String(body.adminName || authUser.email || "Super Admin").trim();
      let nextEntry = {
        ...prevEntry,
        partnerId,
        lastAction: action,
        lastActionAtIso: nowIso
      };
      const applyPartnerApprovalChange = (nextStatus, reasonText) => {
        const regRow = db.prepare("SELECT * FROM partner_registrations WHERE id = ?").get(partnerId);
        const userRow = db.prepare("SELECT * FROM users WHERE id = ?").get(partnerId);
        const deliveryRow = db.prepare("SELECT recordJson FROM delivery_riders WHERE id = ?").get(partnerId);
        if (userRow) {
          db.prepare(
            "UPDATE users SET approvalStatus = ?, autoVerified = 0, isOnline = ?, rejectionReason = ? WHERE id = ?"
          ).run(nextStatus, nextStatus === "approved" ? 1 : 0, nextStatus === "approved" ? null : reasonText, partnerId);
        }
        let updatedRecord = {};
        if (regRow?.recordJson && typeof regRow.recordJson === "string") {
          try {
            updatedRecord = JSON.parse(regRow.recordJson);
          } catch {
            updatedRecord = {};
          }
        } else if (deliveryRow?.recordJson) {
          try {
            updatedRecord = JSON.parse(deliveryRow.recordJson);
          } catch {
            updatedRecord = {};
          }
        } else {
          updatedRecord = {
            id: partnerId,
            serviceId: String(body.serviceId || "drive"),
            name: String(body.partnerName || userRow?.name || "Partner"),
            mobile: String(body.mobile || userRow?.phone || ""),
            phone: String(body.mobile || userRow?.phone || "")
          };
        }
        updatedRecord = {
          ...updatedRecord,
          id: partnerId,
          approvalStatus: nextStatus,
          autoVerified: false,
          rejectReason: nextStatus === "approved" ? "" : reasonText,
          isOnline: nextStatus === "approved" ? Boolean(updatedRecord.isOnline ?? true) : false,
          updatedAt: nowIso
        };
        if (regRow) {
          db.prepare(
            "UPDATE partner_registrations SET approvalStatus = ?, autoVerified = 0, rejectReason = ?, recordJson = ?, updatedAtIso = ? WHERE id = ?"
          ).run(nextStatus, String(updatedRecord.rejectReason || ""), JSON.stringify(updatedRecord), nowIso, partnerId);
        }
        if (deliveryRow?.recordJson) {
          try {
            const parsedDel = JSON.parse(deliveryRow.recordJson);
            const mappedDelStatus = nextStatus === "approved" ? "approved" : nextStatus === "blocked" || nextStatus === "suspended" ? "blocked" : "pending";
            const nextDel = {
              ...parsedDel,
              approvalStatus: mappedDelStatus,
              isOnline: nextStatus === "approved" ? Boolean(parsedDel.isOnline ?? true) : false,
              isAutoBlocked: nextStatus === "approved" ? false : true,
              blockedReason: nextStatus === "approved" ? void 0 : reasonText,
              updatedAtIso: nowIso
            };
            db.prepare(
              "UPDATE delivery_riders SET approvalStatus = ?, isAutoBlocked = ?, recordJson = ?, updatedAtIso = ? WHERE id = ?"
            ).run(mappedDelStatus, nextStatus === "approved" ? 0 : 1, JSON.stringify(nextDel), nowIso, partnerId);
          } catch {
          }
        }
        broadcastServerEvent("partner:approval-updated", { partner: updatedRecord });
      };
      const settings = getSettings();
      const targetPhone = String(body.whatsappNumber || body.mobile || "").trim();
      let whatsappSent = false;
      if (action === "warn") {
        const warnMsg = String(body.message || state.policy.warningMessage).trim();
        nextEntry = {
          ...nextEntry,
          warningActive: true,
          warningMessage: warnMsg,
          warningSentAtIso: nowIso,
          warningSentBy: adminName
        };
        const notifId = `NTF-48H-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        const duePart = body.amountDueText ? ` (Pending: ${String(body.amountDueText)})` : "";
        const fullText = `\u26A0\uFE0F ${state.policy.warningHeadline}${duePart}
${warnMsg}`;
        if (body.sendWhatsApp !== false && targetPhone) {
          const waRes = await sendWhatsAppTextMessage(targetPhone, fullText, settings);
          whatsappSent = Boolean(waRes.ok);
        }
        db.prepare(
          "INSERT INTO app_notifications (id, userId, role, title, message, kind, whatsappSent, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
        ).run(
          notifId,
          partnerId,
          "driver",
          "48-Hour Company Payment Warning",
          fullText,
          "settlement_48h_warning",
          whatsappSent ? 1 : 0,
          nowIso
        );
      } else if (action === "clear_warning") {
        nextEntry = {
          ...nextEntry,
          warningActive: false,
          warningMessage: void 0
        };
      } else if (action === "mark_paid") {
        nextEntry = {
          ...nextEntry,
          warningActive: false,
          warningMessage: void 0,
          clearedAtIso: nowIso
        };
        const deliveryRow = db.prepare("SELECT recordJson FROM delivery_riders WHERE id = ?").get(partnerId);
        if (deliveryRow?.recordJson) {
          try {
            const parsedDel = JSON.parse(deliveryRow.recordJson);
            const nextDel = {
              ...parsedDel,
              isAutoBlocked: false,
              blockedReason: void 0,
              updatedAtIso: nowIso
            };
            db.prepare("UPDATE delivery_riders SET isAutoBlocked = 0, recordJson = ?, updatedAtIso = ? WHERE id = ?").run(
              JSON.stringify(nextDel),
              nowIso,
              partnerId
            );
          } catch {
          }
        }
      } else if (action === "suspend" || action === "block") {
        const nextStatus = action === "block" ? "blocked" : "suspended";
        const reasonText = String(body.message || "").trim() || `Account ${nextStatus === "blocked" ? "Blocked" : "Disabled"} due to unpaid 48-hour company payment dues. Deposit payment & upload receipt to reactivate.`;
        applyPartnerApprovalChange(nextStatus, reasonText);
        nextEntry = {
          ...nextEntry,
          warningActive: true,
          warningMessage: reasonText,
          warningSentAtIso: nowIso,
          warningSentBy: adminName
        };
        const notifId = `NTF-48H-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        if (body.sendWhatsApp !== false && targetPhone) {
          const waRes = await sendWhatsAppTextMessage(targetPhone, `\u{1F6AB} SMART CHOICE: ${reasonText}`, settings);
          whatsappSent = Boolean(waRes.ok);
        }
        db.prepare(
          "INSERT INTO app_notifications (id, userId, role, title, message, kind, whatsappSent, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
        ).run(
          notifId,
          partnerId,
          "driver",
          nextStatus === "blocked" ? "Account Blocked (Unpaid Dues)" : "Account Disabled (Unpaid Dues)",
          reasonText,
          "settlement_48h_restrict",
          whatsappSent ? 1 : 0,
          nowIso
        );
      } else if (action === "unblock") {
        applyPartnerApprovalChange("approved", "");
        nextEntry = {
          ...nextEntry,
          warningActive: false,
          warningMessage: void 0
        };
      } else if (action === "delete") {
        nextEntry = null;
        const deleteTx = db.transaction(() => {
          db.prepare("DELETE FROM customer_auth_credentials WHERE userId = ?").run(partnerId);
          db.prepare("DELETE FROM partner_auth_credentials WHERE userId = ?").run(partnerId);
          db.prepare("DELETE FROM customer_documents WHERE userId = ?").run(partnerId);
          db.prepare("DELETE FROM partner_documents WHERE partnerId = ?").run(partnerId);
          db.prepare("DELETE FROM app_notifications WHERE userId = ?").run(partnerId);
          db.prepare("DELETE FROM wallet_transactions WHERE userId = ?").run(partnerId);
          db.prepare("DELETE FROM delivery_riders WHERE id = ?").run(partnerId);
          db.prepare("DELETE FROM partner_registrations WHERE id = ?").run(partnerId);
          db.prepare("DELETE FROM users WHERE id = ?").run(partnerId);
        });
        deleteTx();
        broadcastServerEvent("partner:deleted", {
          partnerId,
          role: "driver"
        });
      }
      if (nextEntry) {
        nextControls[partnerId] = nextEntry;
      } else {
        delete nextControls[partnerId];
      }
      const saved = saveServerSettlement48hState(state.policy, nextControls, nowIso);
      res.json({ ok: true, whatsappSent, ...saved });
    } catch (err) {
      console.error("Partner 48h settlement control error:", err);
      res.status(500).json({ error: "Could not execute partner settlement control action." });
    }
  });
  app.get("/api/payment-proofs", (_req, res) => {
    try {
      const rows = db.prepare("SELECT * FROM payment_proofs ORDER BY createdAtIso DESC LIMIT 200").all();
      res.json({ proofs: rows });
    } catch {
      res.status(500).json({ error: "Could not load payment proofs." });
    }
  });
  app.post("/api/payment-proofs", (req, res) => {
    try {
      const body = req.body;
      const id = String(body.id || `PRF-${Date.now()}`).trim();
      const photoDataUrl = String(body.photoDataUrl || "");
      if (!photoDataUrl.startsWith("data:image/")) {
        res.status(400).json({ error: "Valid image data URL is required." });
        return;
      }
      const nowIso = String(body.createdAtIso || (/* @__PURE__ */ new Date()).toISOString());
      const record = {
        id,
        serviceId: String(body.serviceId || "general").slice(0, 64),
        serviceLabel: String(body.serviceLabel || "Smart Choice").slice(0, 120),
        customerName: String(body.customerName || "Customer").slice(0, 120),
        customerPhone: body.customerPhone ? String(body.customerPhone).slice(0, 40) : null,
        countryCode: String(body.countryCode || "AE").toUpperCase().slice(0, 12),
        currencyCode: String(body.currencyCode || "AED").toUpperCase().slice(0, 16),
        amount: Math.max(0, Number(body.amount) || 0),
        paymentMethod: String(body.paymentMethod || "Company Bank").slice(0, 80),
        orderId: body.orderId ? String(body.orderId).slice(0, 80) : null,
        referenceNote: body.referenceNote ? String(body.referenceNote).slice(0, 240) : null,
        photoDataUrl,
        captureSource: body.captureSource === "camera" ? "camera" : "gallery",
        status: "Pending Review",
        adminNote: null,
        createdAt: String(
          body.createdAt || new Date(nowIso).toLocaleString([], {
            year: "numeric",
            month: "short",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit"
          })
        ),
        createdAtIso: nowIso
      };
      db.prepare(`
        INSERT OR REPLACE INTO payment_proofs (
          id, serviceId, serviceLabel, customerName, customerPhone, countryCode, currencyCode,
          amount, paymentMethod, orderId, referenceNote, photoDataUrl, captureSource,
          status, adminNote, createdAt, createdAtIso
        ) VALUES (
          @id, @serviceId, @serviceLabel, @customerName, @customerPhone, @countryCode, @currencyCode,
          @amount, @paymentMethod, @orderId, @referenceNote, @photoDataUrl, @captureSource,
          @status, @adminNote, @createdAt, @createdAtIso
        )
      `).run(record);
      broadcastServerEvent("payment-proof:updated", { action: "created", id });
      res.status(201).json({ ok: true, proof: record });
    } catch {
      res.status(500).json({ error: "Could not save payment proof." });
    }
  });
  app.patch("/api/payment-proofs/:id", (req, res) => {
    try {
      const id = String(req.params.id || "").trim();
      const body = req.body;
      const status = body.status === "Verified" || body.status === "Rejected" || body.status === "Pending Review" ? body.status : "Pending Review";
      db.prepare("UPDATE payment_proofs SET status = ?, adminNote = COALESCE(?, adminNote) WHERE id = ?").run(
        status,
        body.adminNote ?? null,
        id
      );
      const updated = db.prepare("SELECT * FROM payment_proofs WHERE id = ?").get(id);
      broadcastServerEvent("payment-proof:updated", { action: "updated", id, status });
      res.json({ ok: true, proof: updated || null });
    } catch {
      res.status(500).json({ error: "Could not update payment proof." });
    }
  });
  app.delete("/api/payment-proofs/:id", (req, res) => {
    try {
      const id = String(req.params.id || "").trim();
      db.prepare("DELETE FROM payment_proofs WHERE id = ?").run(id);
      broadcastServerEvent("payment-proof:updated", { action: "deleted", id });
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: "Could not delete payment proof." });
    }
  });
  app.get("/api/service-visibility", (_req, res) => {
    try {
      const row = db.prepare("SELECT enabledFlagsJson, countryOverridesJson, updatedAt FROM service_visibility_state WHERE id = 'default'").get();
      if (!row) {
        res.json({ initialized: false, enabledFlags: {}, countryServiceOverrides: {}, updatedAt: "" });
        return;
      }
      const enabledFlags = JSON.parse(row.enabledFlagsJson || "{}");
      const countryServiceOverrides = JSON.parse(row.countryOverridesJson || "{}");
      res.json({
        initialized: true,
        enabledFlags,
        countryServiceOverrides,
        updatedAt: row.updatedAt || ""
      });
    } catch {
      res.status(500).json({ error: "Could not load service visibility state." });
    }
  });
  app.post("/api/service-visibility", (req, res) => {
    try {
      const body = req.body || {};
      const cleanFlags = {};
      if (body.enabledFlags && typeof body.enabledFlags === "object") {
        Object.entries(body.enabledFlags).forEach(([k, v]) => {
          if (typeof v === "boolean" && k.trim()) {
            cleanFlags[k.trim()] = v;
          }
        });
      }
      const cleanOverrides = {};
      if (body.countryServiceOverrides && typeof body.countryServiceOverrides === "object") {
        Object.entries(body.countryServiceOverrides).forEach(([countryKey, map]) => {
          const upperCountry = countryKey.trim().toUpperCase();
          if (!upperCountry || upperCountry === "ALL" || !map || typeof map !== "object") return;
          const nextMap = {};
          Object.entries(map).forEach(([svcId, vis]) => {
            if (typeof vis === "boolean" && svcId.trim()) {
              nextMap[svcId.trim()] = vis;
            }
          });
          if (Object.keys(nextMap).length > 0) {
            cleanOverrides[upperCountry] = nextMap;
          }
        });
      }
      const updatedAt = (/* @__PURE__ */ new Date()).toISOString();
      db.prepare(`
        INSERT OR REPLACE INTO service_visibility_state (id, enabledFlagsJson, countryOverridesJson, updatedAt)
        VALUES ('default', ?, ?, ?)
      `).run(JSON.stringify(cleanFlags), JSON.stringify(cleanOverrides), updatedAt);
      const payload = {
        initialized: true,
        enabledFlags: cleanFlags,
        countryServiceOverrides: cleanOverrides,
        updatedAt
      };
      broadcastServerEvent("service_visibility_updated", payload);
      res.json({ ok: true, ...payload });
    } catch {
      res.status(500).json({ error: "Could not save service visibility state." });
    }
  });
  const DEFAULT_SPLASH_IMAGE_PATH = "/assets/aistudio/WhatsApp_Image_2026-11-29_at_1.31.20_PM_ad2f74ce.jpeg";
  const DEFAULT_SPLASH_DURATION_SEC = 2;
  const clampSplashDurationSec = (val) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return DEFAULT_SPLASH_DURATION_SEC;
    return Math.min(15, Math.max(1, Math.round(n)));
  };
  app.get("/api/splash-config", (_req, res) => {
    try {
      const row = db.prepare("SELECT imageUrl, durationSeconds, updatedAt FROM app_splash_config WHERE id = 'default'").get();
      res.json({
        imageUrl: (row?.imageUrl || "").trim() || DEFAULT_SPLASH_IMAGE_PATH,
        durationSeconds: clampSplashDurationSec(row?.durationSeconds),
        updatedAt: row?.updatedAt || ""
      });
    } catch {
      res.status(500).json({ error: "Could not load splash screen config." });
    }
  });
  app.post("/api/splash-config", (req, res) => {
    try {
      const body = req.body || {};
      const existing = db.prepare("SELECT imageUrl, durationSeconds FROM app_splash_config WHERE id = 'default'").get();
      const cleanUrl = typeof body.imageUrl === "string" ? body.imageUrl.trim() || DEFAULT_SPLASH_IMAGE_PATH : (existing?.imageUrl || "").trim() || DEFAULT_SPLASH_IMAGE_PATH;
      const cleanDuration = body.durationSeconds !== void 0 ? clampSplashDurationSec(body.durationSeconds) : clampSplashDurationSec(existing?.durationSeconds);
      const updatedAt = (/* @__PURE__ */ new Date()).toISOString();
      db.prepare(`
        INSERT OR REPLACE INTO app_splash_config (id, imageUrl, durationSeconds, updatedAt)
        VALUES ('default', ?, ?, ?)
      `).run(cleanUrl, cleanDuration, updatedAt);
      const payload = { imageUrl: cleanUrl, durationSeconds: cleanDuration, updatedAt };
      broadcastServerEvent("splash_config_updated", payload);
      res.json({ ok: true, ...payload });
    } catch {
      res.status(500).json({ error: "Could not save splash screen config." });
    }
  });
  app.get("/api/taxi/rates", (_req, res) => {
    try {
      const row = db.prepare("SELECT configJson, updatedAt FROM taxi_fleet_rates_state WHERE id = 'default'").get();
      if (!row || !row.configJson) {
        res.json({ initialized: false, config: null, updatedAt: "" });
        return;
      }
      const config = JSON.parse(row.configJson);
      res.json({
        initialized: true,
        config,
        updatedAt: row.updatedAt || (typeof config.updatedAt === "string" ? config.updatedAt : "")
      });
    } catch {
      res.status(500).json({ error: "Could not load taxi fleet rates." });
    }
  });
  const handleSaveTaxiRates = (req, res) => {
    try {
      const body = req.body || {};
      const rawConfig = body.config && typeof body.config === "object" ? body.config : body;
      if (!rawConfig || typeof rawConfig !== "object" || !Array.isArray(rawConfig.classes)) {
        res.status(400).json({ error: "Valid taxi fleet rates config is required." });
        return;
      }
      const updatedAt = (/* @__PURE__ */ new Date()).toISOString();
      const storedConfig = {
        ...rawConfig,
        updatedAt
      };
      db.prepare(`
        INSERT OR REPLACE INTO taxi_fleet_rates_state (id, configJson, updatedAt)
        VALUES ('default', ?, ?)
      `).run(JSON.stringify(storedConfig), updatedAt);
      const payload = {
        initialized: true,
        config: storedConfig,
        updatedAt
      };
      broadcastServerEvent("taxi:rates-updated", payload);
      res.json({ ok: true, ...payload });
    } catch {
      res.status(500).json({ error: "Could not save taxi fleet rates." });
    }
  };
  app.post("/api/taxi/rates", handleSaveTaxiRates);
  app.put("/api/taxi/rates", handleSaveTaxiRates);
  function getServerDeliverySettings() {
    const defaults = {
      baseFare: 6,
      perKmRate: 2.5,
      minCharge: 8,
      maxCharge: 45,
      cashLimit: 500,
      batchEnabled: true,
      maxBatchOrders: 3,
      maxBatchDistanceKm: 5
    };
    try {
      const row = db.prepare("SELECT valueJson FROM delivery_settings_kv WHERE key = 'global'").get();
      if (row?.valueJson) {
        const parsed = JSON.parse(row.valueJson);
        return { ...defaults, ...parsed };
      }
    } catch {
    }
    return defaults;
  }
  function haversineKmServer(lat1, lng1, lat2, lng2) {
    const toRad = (d) => d * Math.PI / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
  function listServerDeliveryRiders(countryCode) {
    const byId = /* @__PURE__ */ new Map();
    const rows = db.prepare("SELECT recordJson FROM delivery_riders ORDER BY updatedAtIso DESC").all();
    for (const r of rows) {
      try {
        const parsed = JSON.parse(r.recordJson);
        if (parsed?.id) byId.set(String(parsed.id), parsed);
      } catch {
      }
    }
    const partnerRows = db.prepare("SELECT * FROM partner_registrations WHERE LOWER(serviceId) = 'delivery'").all();
    for (const pr of partnerRows) {
      const pid = String(pr.id || "");
      if (!pid || byId.has(pid)) continue;
      let pRec = {};
      try {
        pRec = pr.recordJson ? JSON.parse(String(pr.recordJson)) : {};
      } catch {
        pRec = {};
      }
      const cc = normalizeCountryIso(String(pr.countryCode || pRec.countryCode || "AE"));
      const cityCoords = resolveCityCoordinates(String(pr.city || pRec.city || ""), cc.toLowerCase());
      const rawRiderSt = String(pr.approvalStatus || pRec.approvalStatus || "approved").toLowerCase();
      const st = rawRiderSt === "pending" ? "approved" : rawRiderSt;
      const prRp = pRec.registrationProfile || {};
      const prDel = prRp.deliveryDetails || {};
      const prVehDet = pRec.vehicleDetails || {};
      byId.set(pid, {
        id: pid,
        name: String(pr.name || pRec.name || "Delivery Rider"),
        mobile: String(pr.phone || pRec.mobile || ""),
        email: String(pr.email || pRec.email || ""),
        photoUrl: String(pr.photoUrl || pRec.photoUrl || ""),
        countryCode: cc,
        city: String(pr.city || pRec.city || "Dubai"),
        area: String(pr.area || pRec.area || "Main Area"),
        lat: typeof pRec.currentLat === "number" ? pRec.currentLat : cityCoords.lat,
        lng: typeof pRec.currentLng === "number" ? pRec.currentLng : cityCoords.lng,
        vehicleType: String(prDel.vehicleType || prVehDet.vehicleType || pRec.vehicleType || "Bike"),
        plateNumber: String(prDel.plateNumber || prVehDet.vehicleNumberPlate || pRec.plateNumber || ""),
        approvalStatus: st === "blocked" || st === "suspended" ? "blocked" : st === "rejected" ? "rejected" : "approved",
        isOnline: st !== "blocked" && st !== "suspended" && st !== "rejected" && Boolean(pRec.isOnline ?? true),
        isAutoBlocked: false,
        updatedAtIso: String(pr.updatedAtIso || (/* @__PURE__ */ new Date()).toISOString())
      });
    }
    const all = Array.from(byId.values());
    if (!countryCode || countryCode === "ALL") return all;
    const normCc = normalizeCountryIso(countryCode);
    return all.filter((r) => isSameCountry(String(r.countryCode || "AE"), normCc));
  }
  function listActiveDeliveryDispatchesServer() {
    const rows = db.prepare("SELECT recordJson FROM delivery_dispatch_orders WHERE stage NOT IN ('delivered', 'cancelled') ORDER BY createdAtIso ASC").all();
    return rows.map((r) => {
      try {
        return JSON.parse(r.recordJson);
      } catch {
        return null;
      }
    }).filter((x) => Boolean(x));
  }
  function selectBestOnlineDeliveryRiderServer(params) {
    const excludeSet = new Set(params.excludeRiderIds || []);
    const riders = listServerDeliveryRiders(params.countryCode).filter((r) => {
      const id = String(r.id || "");
      if (!id || excludeSet.has(id) || String(r.approvalStatus || "").toLowerCase() !== "approved" || !Boolean(r.isOnline) || Boolean(r.isAutoBlocked)) {
        return false;
      }
      if (params.vehicleType && !vehiclesStrictlyMatchServer(params.vehicleType, String(r.vehicleType || ""), "delivery")) {
        return false;
      }
      return true;
    });
    if (riders.length === 0) return null;
    const activeDispatches = listActiveDeliveryDispatchesServer();
    const activeByRider = /* @__PURE__ */ new Map();
    for (const d of activeDispatches) {
      const rid = String(d.assignedRiderId || "").trim();
      if (!rid) continue;
      const list = activeByRider.get(rid) || [];
      list.push(d);
      activeByRider.set(rid, list);
    }
    const deliveryMaxKm = getServiceRadiusKmServer("delivery");
    const idleRiders = riders.filter((r) => {
      if ((activeByRider.get(String(r.id)) || []).length > 0) return false;
      const rDist = haversineKmServer(
        params.storeLat,
        params.storeLng,
        Number(r.lat) || params.storeLat,
        Number(r.lng) || params.storeLng
      );
      return rDist <= deliveryMaxKm;
    }).sort((a, b) => {
      const da = haversineKmServer(params.storeLat, params.storeLng, Number(a.lat) || params.storeLat, Number(a.lng) || params.storeLng);
      const dbDist = haversineKmServer(params.storeLat, params.storeLng, Number(b.lat) || params.storeLat, Number(b.lng) || params.storeLng);
      return da - dbDist;
    });
    if (idleRiders.length > 0) {
      return { rider: idleRiders[0], joinedOrders: [] };
    }
    return null;
  }
  function hasRiderActiveIncompleteOrderServer(riderId, excludeOrderId) {
    const cleanRiderId = String(riderId || "").trim();
    if (!cleanRiderId) return { hasActive: false };
    const row = excludeOrderId ? db.prepare(
      "SELECT id FROM delivery_dispatch_orders WHERE assignedRiderId = ? AND id != ? AND stage NOT IN ('delivered', 'cancelled') LIMIT 1"
    ).get(cleanRiderId, excludeOrderId) : db.prepare(
      "SELECT id FROM delivery_dispatch_orders WHERE assignedRiderId = ? AND stage NOT IN ('delivered', 'cancelled') LIMIT 1"
    ).get(cleanRiderId);
    return row?.id ? { hasActive: true, activeOrderId: String(row.id) } : { hasActive: false };
  }
  function persistDispatchOrderServer(order) {
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const id = String(order.id);
    const createdAtIso = String(order.createdAtIso || nowIso);
    const normalized = {
      ...order,
      id,
      countryCode: normalizeCountryIso(String(order.countryCode || "AE")),
      createdAtIso,
      updatedAtIso: nowIso
    };
    db.prepare(`
      INSERT INTO delivery_dispatch_orders (
        id, sourceServiceId, countryCode, assignedRiderId, assignedRiderUid,
        stage, batchId, recordJson, createdAtIso, updatedAtIso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        sourceServiceId = excluded.sourceServiceId,
        countryCode = excluded.countryCode,
        assignedRiderId = excluded.assignedRiderId,
        assignedRiderUid = excluded.assignedRiderUid,
        stage = excluded.stage,
        batchId = excluded.batchId,
        recordJson = excluded.recordJson,
        updatedAtIso = excluded.updatedAtIso
    `).run(
      id,
      String(normalized.sourceServiceId || "eats"),
      String(normalized.countryCode),
      normalized.assignedRiderId ? String(normalized.assignedRiderId) : "",
      normalized.assignedRiderUid ? String(normalized.assignedRiderUid) : null,
      String(normalized.stage || "awaiting_store"),
      normalized.batchId ? String(normalized.batchId) : null,
      JSON.stringify(normalized),
      createdAtIso,
      nowIso
    );
    return normalized;
  }
  function stampAssignedRiderToServiceOrderServer(dispatchOrder) {
    const orderId = String(dispatchOrder.id || "");
    if (!orderId) return;
    const svcRow = db.prepare("SELECT recordJson, metaJson FROM service_orders WHERE id = ?").get(orderId);
    if (!svcRow?.recordJson) return;
    try {
      const parsed = JSON.parse(svcRow.recordJson);
      const stageStr = String(dispatchOrder.stage || "awaiting_store");
      const isAcceptedAssign = Boolean(dispatchOrder.assignedRiderId) && stageStr !== "awaiting_store";
      const curIdx = Number(parsed.flowStageIndex || 0);
      const nextIdx = stageStr === "delivered" ? Math.max(curIdx, 5) : stageStr === "out_for_delivery" ? Math.max(curIdx, 4) : stageStr === "picked_up" ? Math.max(curIdx, 3) : isAcceptedAssign ? Math.max(curIdx, 2) : curIdx;
      const nextLabel = stageStr === "delivered" ? "Delivered / Completed" : stageStr === "out_for_delivery" ? "On Delivery" : stageStr === "picked_up" ? "Picked Up" : isAcceptedAssign ? "Rider Assigned - Rider is on the way" : String(parsed.flowStageLabel || "Waiting for Rider Acceptance");
      const riderIdStr = String(dispatchOrder.assignedRiderId || "").trim();
      const riderRecord = riderIdStr ? listServerDeliveryRiders().find((r) => String(r.id) === riderIdStr) : void 0;
      const riderVehicleType = String(
        dispatchOrder.assignedRiderVehicleType || riderRecord?.vehicleType || ""
      ).trim();
      const riderPlateNumber = String(
        dispatchOrder.assignedRiderPlateNumber || riderRecord?.plateNumber || ""
      ).trim();
      const riderPhoto = String(
        dispatchOrder.assignedRiderPhoto || riderRecord?.photoUrl || ""
      ).trim();
      const riderMobile = String(
        dispatchOrder.assignedRiderMobile || riderRecord?.mobile || ""
      ).trim();
      const riderName = String(
        dispatchOrder.assignedRiderName || riderRecord?.name || ""
      ).trim();
      const updated = {
        ...parsed,
        fulfillmentType: "delivery",
        ...isAcceptedAssign ? {
          assignedRiderId: riderIdStr,
          assignedRiderName: riderName || "Delivery Rider",
          assignedRiderMobile: riderMobile,
          assignedRiderPhoto: riderPhoto,
          assignedRiderVehicleType: riderVehicleType,
          assignedRiderPlateNumber: riderPlateNumber,
          bookingStatus: stageStr === "delivered" ? "completed" : "in_progress"
        } : {
          assignedRiderId: "",
          assignedRiderName: "",
          assignedRiderMobile: "",
          assignedRiderPhoto: "",
          assignedRiderVehicleType: "",
          assignedRiderPlateNumber: ""
        },
        flowStageIndex: nextIdx,
        flowStageLabel: nextLabel,
        deliveryDispatchStatus: stageStr
      };
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      db.prepare("UPDATE service_orders SET recordJson = ?, updatedAtIso = ? WHERE id = ?").run(
        JSON.stringify(updated),
        nowIso,
        orderId
      );
      let metaParsed;
      try {
        metaParsed = svcRow.metaJson ? JSON.parse(svcRow.metaJson) : void 0;
      } catch {
        metaParsed = void 0;
      }
      broadcastServerEvent("service-order:updated", { order: updated, meta: metaParsed });
      try {
        upsertOrderGroupChatRoomServer({
          orderId,
          serviceId: String(updated.serviceId || dispatchOrder.sourceServiceId || "eats"),
          customerName: String(updated.customerName || dispatchOrder.customerName || "Customer"),
          customerPhone: updated.customerPhone ? String(updated.customerPhone) : void 0,
          partnerId: updated.partnerId ? String(updated.partnerId) : void 0,
          partnerName: updated.partnerName ? String(updated.partnerName) : void 0,
          riderId: isAcceptedAssign ? riderIdStr : void 0,
          riderName: isAcceptedAssign ? riderName || void 0 : void 0,
          riderMobile: isAcceptedAssign ? riderMobile || void 0 : void 0,
          orderSummary: String(updated.summary || dispatchOrder.summary || ""),
          orderStatus: nextLabel,
          countryCode: String(updated.countryCode || dispatchOrder.countryCode || "AE")
        });
      } catch {
      }
    } catch {
    }
  }
  function autoAssignWaitingDispatchesToRiderServer(rider) {
    const riderId = String(rider.id || "");
    if (!riderId || String(rider.approvalStatus || "").toLowerCase() !== "approved" || !Boolean(rider.isOnline) || Boolean(rider.isAutoBlocked)) {
      return [];
    }
    if (hasRiderActiveIncompleteOrderServer(riderId).hasActive) {
      return [];
    }
    const riderCc = normalizeCountryIso(String(rider.countryCode || "AE"));
    const waitingOrders = db.prepare(
      "SELECT recordJson FROM delivery_dispatch_orders WHERE (stage = 'awaiting_store' OR COALESCE(assignedRiderId, '') = '') AND stage NOT IN ('delivered', 'cancelled') ORDER BY createdAtIso ASC"
    ).all();
    const offered = [];
    const nowMs = Date.now();
    const offerExpiresAtIso = new Date(nowMs + 3e4).toISOString();
    for (const row of waitingOrders) {
      try {
        const ord = JSON.parse(row.recordJson);
        if (!isSameCountry(String(ord.countryCode || "AE"), riderCc)) continue;
        if (ord.vehicleType && !vehiclesStrictlyMatchServer(
          String(ord.vehicleType),
          String(rider.vehicleType || ""),
          "delivery"
        )) {
          continue;
        }
        const rejectedIds = Array.isArray(ord.rejectedRiderIds) ? ord.rejectedRiderIds.map((x) => String(x)) : [];
        if (rejectedIds.includes(riderId)) continue;
        const timedOutIds = Array.isArray(ord.timedOutRiderIds) ? ord.timedOutRiderIds.map((x) => String(x)) : [];
        if (timedOutIds.includes(riderId)) continue;
        const curOffered = String(ord.offeredRiderId || "");
        const expMs = Date.parse(String(ord.offerExpiresAtIso || "")) || 0;
        if (curOffered && curOffered !== riderId && expMs > nowMs) continue;
        const updatedOrd = {
          ...ord,
          stage: "awaiting_store",
          status: "pending",
          assignedRiderId: "",
          assignedRiderName: `Offering to ${String(rider.name || "Rider")}...`,
          offeredRiderId: riderId,
          ...rider.riderUid ? { offeredRiderUid: String(rider.riderUid) } : {},
          offerExpiresAtIso,
          needsAdminManualAssign: false,
          rejectedRiderIds: rejectedIds
        };
        const persisted = persistDispatchOrderServer(updatedOrd);
        offered.push(persisted);
        broadcastServerEvent("delivery:dispatch-updated", { order: persisted });
        break;
      } catch {
      }
    }
    return offered;
  }
  function syncDeliveryRiderFromPartnerPayloadServer(payload) {
    const id = String(payload.id).trim();
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const existingRow = db.prepare("SELECT recordJson FROM delivery_riders WHERE id = ?").get(id);
    let existing = {};
    if (existingRow?.recordJson) {
      try {
        existing = JSON.parse(existingRow.recordJson);
      } catch {
        existing = {};
      }
    }
    const cc = normalizeCountryIso(String(payload.countryCode || existing.countryCode || "AE"));
    const cityStr = String(payload.city || existing.city || "Dubai");
    const fallbackCoords = resolveCityCoordinates(cityStr, cc.toLowerCase());
    const rawStatus = String(payload.approvalStatus || existing.approvalStatus || "approved").toLowerCase();
    const normalizedStatus = rawStatus === "rejected" ? "rejected" : rawStatus === "blocked" || rawStatus === "suspended" ? "blocked" : "approved";
    const isBlocked = Boolean(payload.isAutoBlocked ?? existing.isAutoBlocked ?? false);
    const isOnline = normalizedStatus === "approved" && !isBlocked ? typeof payload.isOnline === "boolean" ? payload.isOnline : typeof existing.isOnline === "boolean" ? Boolean(existing.isOnline) : true : false;
    const merged = {
      ...existing,
      ...payload,
      id,
      ...payload.riderUid || existing.riderUid ? { riderUid: payload.riderUid || existing.riderUid } : {},
      name: String(payload.name || existing.name || "Delivery Rider"),
      mobile: String(payload.mobile || payload.phone || existing.mobile || ""),
      whatsappNumber: String(
        payload.whatsappNumber || existing.whatsappNumber || payload.mobile || payload.phone || existing.mobile || ""
      ),
      email: String(payload.email || existing.email || ""),
      photoUrl: String(payload.photoUrl || existing.photoUrl || ""),
      countryCode: cc,
      city: cityStr,
      area: String(payload.area || existing.area || "Main Area"),
      lat: typeof payload.lat === "number" && Number.isFinite(payload.lat) ? payload.lat : typeof existing.lat === "number" ? existing.lat : fallbackCoords.lat,
      lng: typeof payload.lng === "number" && Number.isFinite(payload.lng) ? payload.lng : typeof existing.lng === "number" ? existing.lng : fallbackCoords.lng,
      vehicleType: String(payload.vehicleType || existing.vehicleType || "Bike"),
      plateNumber: String(payload.plateNumber || existing.plateNumber || ""),
      approvalStatus: normalizedStatus,
      isAutoBlocked: isBlocked,
      isOnline,
      updatedAtIso: nowIso
    };
    db.prepare(`
      INSERT INTO delivery_riders (
        id, riderUid, name, countryCode, city, isOnline, approvalStatus,
        isAutoBlocked, lat, lng, recordJson, updatedAtIso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        riderUid = COALESCE(excluded.riderUid, delivery_riders.riderUid),
        name = excluded.name,
        countryCode = excluded.countryCode,
        city = excluded.city,
        isOnline = excluded.isOnline,
        approvalStatus = excluded.approvalStatus,
        isAutoBlocked = excluded.isAutoBlocked,
        lat = excluded.lat,
        lng = excluded.lng,
        recordJson = excluded.recordJson,
        updatedAtIso = excluded.updatedAtIso
    `).run(
      id,
      merged.riderUid ? String(merged.riderUid) : null,
      String(merged.name),
      cc,
      cityStr,
      isOnline ? 1 : 0,
      normalizedStatus,
      isBlocked ? 1 : 0,
      Number(merged.lat),
      Number(merged.lng),
      JSON.stringify(merged),
      nowIso
    );
    broadcastServerEvent("delivery:rider-updated", { rider: merged });
    const claimedOrders = autoAssignWaitingDispatchesToRiderServer(merged);
    return { rider: merged, claimedOrders };
  }
  function ensureDeliveryDispatchFromServiceOrderServer(svcOrder) {
    const orderId = String(svcOrder.id || "").trim();
    const svc = String(svcOrder.serviceId || "").toLowerCase();
    if (!orderId || svc !== "eats" && svc !== "mart" && svc !== "marketplace") return null;
    if (svcOrder.fulfillmentType === "pickup") return null;
    const existingRow = db.prepare("SELECT recordJson FROM delivery_dispatch_orders WHERE id = ?").get(orderId);
    if (existingRow?.recordJson) {
      try {
        const existingDispatch = JSON.parse(existingRow.recordJson);
        if (existingDispatch.assignedRiderId) return existingDispatch;
      } catch {
      }
    }
    const cc = normalizeCountryIso(String(svcOrder.countryCode || "AE"));
    const cityCoords = resolveCityCoordinates(String(svcOrder.orderCity || svcOrder.customerAddress || ""), cc.toLowerCase());
    const storeLat = Number(svcOrder.storeLat) || cityCoords.lat;
    const storeLng = Number(svcOrder.storeLng) || cityCoords.lng;
    const customerLat = typeof svcOrder.customerLat === "number" ? svcOrder.customerLat : storeLat + 0.012;
    const customerLng = typeof svcOrder.customerLng === "number" ? svcOrder.customerLng : storeLng + 0.012;
    const cfg = getServerDeliverySettings();
    const distKm = typeof svcOrder.distanceKm === "number" && Number.isFinite(svcOrder.distanceKm) ? Math.max(0.5, svcOrder.distanceKm) : Math.max(1.5, Math.round(haversineKmServer(storeLat, storeLng, customerLat, customerLng) * 10) / 10);
    const fee = typeof svcOrder.deliveryCharge === "number" && Number(svcOrder.deliveryCharge) > 0 ? Number(svcOrder.deliveryCharge) : Math.min(cfg.maxCharge, Math.max(cfg.minCharge, Math.round((cfg.baseFare + distKm * cfg.perKmRate) * 100) / 100));
    const reqDeliveryVeh = svcOrder.vehicleType ? String(svcOrder.vehicleType) : void 0;
    const match = selectBestOnlineDeliveryRiderServer({
      countryCode: cc,
      storeLat,
      storeLng,
      customerLat,
      customerLng,
      vehicleType: reqDeliveryVeh
    });
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const offerExpiresAtIso = match ? new Date(Date.now() + 3e4).toISOString() : "";
    const dispatchOrder = {
      id: orderId,
      sourceServiceId: svc,
      storePartnerId: String(svcOrder.partnerId || ""),
      storeName: String(svcOrder.partnerName || `${svc.toUpperCase()} Partner`),
      storeAddress: String(svcOrder.orderCity || svcOrder.customerAddress || cc),
      storeLat,
      storeLng,
      customerName: String(svcOrder.customerName || "Customer"),
      customerPhone: String(svcOrder.customerPhone || ""),
      customerAddress: String(svcOrder.customerAddress || cc),
      customerLat,
      customerLng,
      countryCode: cc,
      ...reqDeliveryVeh ? { vehicleType: reqDeliveryVeh } : {},
      summary: String(svcOrder.summary || `${svc.toUpperCase()} Delivery`),
      orderTotal: Number(svcOrder.amount) || 0,
      deliveryCharge: fee,
      distanceKm: distKm,
      paymentMethod: String(svcOrder.paymentMethod || "Card"),
      isCashOrder: /cash|cod/i.test(String(svcOrder.paymentMethod || "")),
      assignedRiderId: "",
      assignedRiderName: match ? `Offering to ${String(match.rider.name || "Rider")}...` : "Waiting for Rider / Admin Assign",
      assignedRiderMobile: "",
      assignedRiderPhoto: "",
      stage: "awaiting_store",
      status: "pending",
      offeredRiderId: match ? String(match.rider.id) : "",
      ...match?.rider.riderUid ? { offeredRiderUid: String(match.rider.riderUid) } : {},
      offerExpiresAtIso,
      rejectedRiderIds: [],
      needsAdminManualAssign: !match,
      createdAt: String(svcOrder.createdAt || nowIso),
      createdAtIso: String(svcOrder.createdAtIso || nowIso)
    };
    const persisted = persistDispatchOrderServer(dispatchOrder);
    broadcastServerEvent("delivery:dispatch-updated", { order: persisted });
    void dispatchHighPriorityOrderPushToPartners({
      id: `DEL-${orderId}`,
      serviceId: "delivery",
      rawServiceId: "delivery",
      serviceLabel: "DELIVERY RIDER",
      partnerId: match ? String(match.rider.id) : "",
      countryCode: cc,
      customerName: String(svcOrder.customerName || "Customer"),
      summary: `${String(svcOrder.partnerName || svc.toUpperCase())} \u279C ${String(svcOrder.customerAddress || cc)}`,
      amount: fee,
      bookingStatus: "pending"
    });
    if (match?.rider) {
      void dispatchDeliveryRiderWhatsAppOffer(persisted, match.rider);
    }
    return persisted;
  }
  app.get("/api/delivery/state", (req, res) => {
    try {
      const countryFilter = typeof req.query.countryCode === "string" && req.query.countryCode.trim() ? normalizeCountryIso(req.query.countryCode) : "";
      const riders = listServerDeliveryRiders(countryFilter || void 0);
      const dispatchRows = db.prepare("SELECT recordJson FROM delivery_dispatch_orders ORDER BY updatedAtIso DESC LIMIT 300").all();
      const dispatchOrders = dispatchRows.map((r) => {
        try {
          return JSON.parse(r.recordJson);
        } catch {
          return null;
        }
      }).filter((x) => {
        if (!x) return false;
        if (countryFilter && !isSameCountry(String(x.countryCode || "AE"), countryFilter)) return false;
        return true;
      });
      const batchRows = db.prepare("SELECT recordJson FROM delivery_batches ORDER BY updatedAtIso DESC LIMIT 150").all();
      const batches = batchRows.map((r) => {
        try {
          return JSON.parse(r.recordJson);
        } catch {
          return null;
        }
      }).filter((x) => {
        if (!x) return false;
        if (countryFilter && !isSameCountry(String(x.countryCode || "AE"), countryFilter)) return false;
        return true;
      });
      const settings = getServerDeliverySettings();
      const { commissionType: _ct, commissionValue: _cv, ...safeSettings } = settings;
      void _ct;
      void _cv;
      res.json({
        ok: true,
        riders,
        dispatchOrders,
        batches,
        settings: safeSettings
      });
    } catch {
      res.status(500).json({ error: "Could not load delivery state." });
    }
  });
  app.post("/api/delivery/riders/sync", (req, res) => {
    try {
      const rider = req.body?.rider || req.body;
      if (!rider || !rider.id) {
        res.status(400).json({ error: "rider.id is required." });
        return;
      }
      const { rider: synced, claimedOrders } = syncDeliveryRiderFromPartnerPayloadServer({
        ...rider,
        id: String(rider.id),
        name: String(rider.name || "Delivery Rider")
      });
      res.json({ ok: true, rider: synced, claimedOrders });
    } catch {
      res.status(500).json({ error: "Could not sync delivery rider." });
    }
  });
  app.post("/api/delivery/dispatch", (req, res) => {
    try {
      const body = req.body || {};
      const ord = body.order;
      if (!ord || !ord.id) {
        res.status(400).json({ error: "order.id is required." });
        return;
      }
      const id = String(ord.id);
      const cc = normalizeCountryIso(String(ord.countryCode || "AE"));
      const storeLat = Number(ord.storeLat) || 25.2048;
      const storeLng = Number(ord.storeLng) || 55.2708;
      const customerLat = Number(ord.customerLat) || storeLat + 0.012;
      const customerLng = Number(ord.customerLng) || storeLng + 0.012;
      const deliveryMaxKm = getServiceRadiusKmServer("delivery");
      const ordDistanceKm = typeof ord.distanceKm === "number" && Number.isFinite(ord.distanceKm) ? ord.distanceKm : haversineKmServer(storeLat, storeLng, customerLat, customerLng);
      if (ordDistanceKm > deliveryMaxKm) {
        res.status(400).json({
          error: `Delivery distance (${ordDistanceKm.toFixed(1)} KM) exceeds Admin's ${deliveryMaxKm} KM Delivery limit.`,
          outOfKmRange: true,
          maxRadiusKm: deliveryMaxKm
        });
        return;
      }
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      let finalOrder = { ...ord, id, countryCode: cc };
      const shouldOfferToOnline = body.autoAssign !== false && !finalOrder.assignedRiderId && (!finalOrder.stage || finalOrder.stage === "awaiting_store");
      let offeredRiderRecord = null;
      if (shouldOfferToOnline) {
        const rejectedIds = Array.isArray(finalOrder.rejectedRiderIds) ? finalOrder.rejectedRiderIds.map((x) => String(x)) : [];
        const match = selectBestOnlineDeliveryRiderServer({
          countryCode: cc,
          storeLat,
          storeLng,
          customerLat,
          customerLng,
          vehicleType: ord.vehicleType ? String(ord.vehicleType) : void 0,
          excludeRiderIds: rejectedIds
        });
        if (match) {
          offeredRiderRecord = match.rider;
          finalOrder = {
            ...finalOrder,
            assignedRiderId: "",
            assignedRiderName: `Offering to ${String(match.rider.name || "Rider")}...`,
            assignedRiderMobile: "",
            assignedRiderPhoto: "",
            stage: "awaiting_store",
            status: "pending",
            offeredRiderId: String(match.rider.id),
            ...match.rider.riderUid ? { offeredRiderUid: String(match.rider.riderUid) } : {},
            offerExpiresAtIso: new Date(Date.now() + 3e4).toISOString(),
            rejectedRiderIds: rejectedIds,
            needsAdminManualAssign: false
          };
        } else {
          finalOrder = {
            ...finalOrder,
            assignedRiderId: "",
            assignedRiderName: "No Rider Accepted \u2014 Pending Admin",
            stage: "awaiting_store",
            status: "pending",
            offeredRiderId: "",
            offerExpiresAtIso: "",
            rejectedRiderIds: rejectedIds,
            needsAdminManualAssign: true
          };
        }
      }
      const persisted = persistDispatchOrderServer(finalOrder);
      broadcastServerEvent("delivery:dispatch-updated", { order: persisted });
      if (offeredRiderRecord) {
        void dispatchDeliveryRiderWhatsAppOffer(persisted, offeredRiderRecord);
      }
      if (persisted.assignedRiderId && persisted.stage !== "awaiting_store") {
        stampAssignedRiderToServiceOrderServer(persisted);
      }
      res.json({ ok: true, order: persisted, assigned: Boolean(persisted.assignedRiderId) });
    } catch {
      res.status(500).json({ error: "Could not dispatch delivery order." });
    }
  });
  app.post("/api/delivery/dispatch/:id/respond", (req, res) => {
    try {
      const id = String(req.params.id || "").trim();
      const body = req.body || {};
      if (!id || !body.action) {
        res.status(400).json({ error: "id and action are required." });
        return;
      }
      const existingRow = db.prepare("SELECT recordJson FROM delivery_dispatch_orders WHERE id = ?").get(id);
      if (!existingRow?.recordJson) {
        res.status(404).json({ error: "Dispatch order not found." });
        return;
      }
      const existing = JSON.parse(existingRow.recordJson);
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      const cc = normalizeCountryIso(String(existing.countryCode || "AE"));
      const riderId = String(body.riderId || "").trim();
      const riderRecord = listServerDeliveryRiders().find((r) => String(r.id) === riderId);
      if (body.action === "accept" || body.action === "admin_assign") {
        if (!riderId) {
          res.status(400).json({ error: "riderId is required." });
          return;
        }
        if (riderRecord?.countryCode && !isSameCountry(String(riderRecord.countryCode), cc)) {
          res.status(403).json({
            error: `Cross-country delivery blocked: Order is in ${cc}, rider is in ${String(riderRecord.countryCode)}.`
          });
          return;
        }
        if (existing.vehicleType && riderRecord?.vehicleType && !vehiclesStrictlyMatchServer(
          String(existing.vehicleType),
          String(riderRecord.vehicleType),
          "delivery"
        )) {
          res.status(403).json({
            error: `Vehicle mismatch: Order requires ${String(existing.vehicleType)}, rider operates ${String(riderRecord.vehicleType)}.`
          });
          return;
        }
        if (body.action === "accept" && existing.assignedRiderId && String(existing.assignedRiderId) !== riderId && existing.stage !== "awaiting_store") {
          res.status(409).json({ error: "Order already accepted by another rider." });
          return;
        }
        const activeLock = hasRiderActiveIncompleteOrderServer(riderId, id);
        if (activeLock.hasActive) {
          res.status(409).json({
            ok: false,
            code: "ACTIVE_ORDER_IN_PROGRESS",
            activeOrderId: activeLock.activeOrderId,
            error: `Complete your active order (#${activeLock.activeOrderId}) before accepting another order.`
          });
          return;
        }
        const updated2 = {
          ...existing,
          stage: "assigned",
          status: "accepted",
          assignedRiderId: riderId,
          ...body.riderUid || riderRecord?.riderUid ? { assignedRiderUid: String(body.riderUid || riderRecord?.riderUid) } : {},
          assignedRiderName: String(body.riderName || riderRecord?.name || "Delivery Rider"),
          assignedRiderMobile: String(body.riderMobile || riderRecord?.mobile || ""),
          assignedRiderPhoto: String(body.riderPhoto || riderRecord?.photoUrl || ""),
          assignedRiderVehicleType: String(riderRecord?.vehicleType || existing.assignedRiderVehicleType || ""),
          assignedRiderPlateNumber: String(riderRecord?.plateNumber || existing.assignedRiderPlateNumber || ""),
          assignedAtIso: String(existing.assignedAtIso || nowIso),
          offeredRiderId: "",
          offeredRiderUid: "",
          offerExpiresAtIso: "",
          needsAdminManualAssign: false
        };
        const persisted2 = persistDispatchOrderServer(updated2);
        broadcastServerEvent("delivery:dispatch-updated", { order: persisted2 });
        stampAssignedRiderToServiceOrderServer(persisted2);
        try {
          upsertOrderGroupChatRoomServer({
            orderId: id,
            serviceId: String(persisted2.sourceServiceId || "eats"),
            customerName: String(persisted2.customerName || "Customer"),
            customerPhone: persisted2.customerPhone ? String(persisted2.customerPhone) : void 0,
            partnerId: persisted2.storePartnerId ? String(persisted2.storePartnerId) : void 0,
            partnerName: persisted2.storeName ? String(persisted2.storeName) : void 0,
            riderId: String(persisted2.assignedRiderId || ""),
            riderName: String(persisted2.assignedRiderName || ""),
            riderMobile: String(persisted2.assignedRiderMobile || ""),
            orderSummary: String(persisted2.summary || ""),
            orderStatus: "Rider Assigned - Rider is on the way",
            countryCode: String(persisted2.countryCode || "AE")
          });
        } catch {
        }
        res.json({ ok: true, order: persisted2 });
        return;
      }
      const prevRejected = Array.isArray(existing.rejectedRiderIds) ? existing.rejectedRiderIds.map((x) => String(x)) : [];
      const prevTimedOut = Array.isArray(existing.timedOutRiderIds) ? existing.timedOutRiderIds.map((x) => String(x)) : [];
      const nextRejected = body.action === "reject" && riderId ? Array.from(/* @__PURE__ */ new Set([...prevRejected, riderId])) : prevRejected;
      const nextTimedOut = body.action === "timeout" && riderId ? Array.from(/* @__PURE__ */ new Set([...prevTimedOut, riderId])) : prevTimedOut;
      const nextMatch = selectBestOnlineDeliveryRiderServer({
        countryCode: cc,
        storeLat: Number(existing.storeLat) || 25.2048,
        storeLng: Number(existing.storeLng) || 55.2708,
        customerLat: Number(existing.customerLat) || 25.2148,
        customerLng: Number(existing.customerLng) || 55.2808,
        vehicleType: existing.vehicleType ? String(existing.vehicleType) : void 0,
        excludeRiderIds: Array.from(/* @__PURE__ */ new Set([...nextRejected, ...nextTimedOut]))
      });
      const updated = {
        ...existing,
        stage: "awaiting_store",
        status: "pending",
        assignedRiderId: "",
        assignedRiderMobile: "",
        assignedRiderPhoto: "",
        assignedRiderVehicleType: "",
        assignedRiderPlateNumber: "",
        rejectedRiderIds: nextRejected,
        timedOutRiderIds: nextTimedOut,
        offeredRiderId: nextMatch ? String(nextMatch.rider.id) : "",
        ...nextMatch?.rider.riderUid ? { offeredRiderUid: String(nextMatch.rider.riderUid) } : { offeredRiderUid: "" },
        offerExpiresAtIso: nextMatch ? new Date(Date.now() + 3e4).toISOString() : "",
        needsAdminManualAssign: !nextMatch,
        assignedRiderName: nextMatch ? `Offering to ${String(nextMatch.rider.name || "Rider")}...` : "Open in New Orders List"
      };
      const persisted = persistDispatchOrderServer(updated);
      broadcastServerEvent("delivery:dispatch-updated", { order: persisted });
      if (nextMatch?.rider) {
        void dispatchDeliveryRiderWhatsAppOffer(persisted, nextMatch.rider);
      }
      stampAssignedRiderToServiceOrderServer(persisted);
      res.json({
        ok: true,
        order: persisted,
        nextRiderName: nextMatch ? String(nextMatch.rider.name || "") : void 0,
        needsAdminManualAssign: !nextMatch
      });
    } catch {
      res.status(500).json({ error: "Could not process rider offer response." });
    }
  });
  app.patch("/api/delivery/dispatch/:id", (req, res) => {
    try {
      const id = String(req.params.id || "").trim();
      const patch = req.body?.order || req.body;
      if (!id || !patch) {
        res.status(400).json({ error: "Dispatch order id and patch are required." });
        return;
      }
      const existingRow = db.prepare("SELECT recordJson FROM delivery_dispatch_orders WHERE id = ?").get(id);
      let existing = {};
      if (existingRow?.recordJson) {
        try {
          existing = JSON.parse(existingRow.recordJson);
        } catch {
          existing = {};
        }
      }
      const merged = { ...existing, ...patch, id };
      const persisted = persistDispatchOrderServer(merged);
      broadcastServerEvent("delivery:dispatch-updated", { order: persisted });
      stampAssignedRiderToServiceOrderServer(persisted);
      res.json({ ok: true, order: persisted });
    } catch {
      res.status(500).json({ error: "Could not update dispatch order." });
    }
  });
  app.post("/api/delivery/batches/sync", (req, res) => {
    try {
      const batch = req.body?.batch || req.body;
      if (!batch || !batch.id || !batch.riderId) {
        res.status(400).json({ error: "batch.id and batch.riderId are required." });
        return;
      }
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      const id = String(batch.id);
      const cc = normalizeCountryIso(String(batch.countryCode || "AE"));
      const saved = { ...batch, id, countryCode: cc, updatedAtIso: nowIso };
      db.prepare(`
        INSERT INTO delivery_batches (id, riderId, riderUid, countryCode, status, recordJson, updatedAtIso)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          riderId = excluded.riderId,
          riderUid = excluded.riderUid,
          countryCode = excluded.countryCode,
          status = excluded.status,
          recordJson = excluded.recordJson,
          updatedAtIso = excluded.updatedAtIso
      `).run(
        id,
        String(batch.riderId),
        batch.riderUid ? String(batch.riderUid) : null,
        cc,
        String(batch.status || "active"),
        JSON.stringify(saved),
        nowIso
      );
      broadcastServerEvent("delivery:batch-updated", { batch: saved });
      res.json({ ok: true, batch: saved });
    } catch {
      res.status(500).json({ error: "Could not sync delivery batch." });
    }
  });
  app.post("/api/delivery/settings", (req, res) => {
    try {
      const raw = req.body?.settings || req.body;
      if (!raw || typeof raw !== "object") {
        res.status(400).json({ error: "settings payload required." });
        return;
      }
      const { commissionType: _ct, commissionValue: _cv, ...safeFields } = raw;
      void _ct;
      void _cv;
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      const merged = { ...getServerDeliverySettings(), ...safeFields, updatedAtIso: nowIso };
      db.prepare(`
        INSERT INTO delivery_settings_kv (key, valueJson, updatedAtIso)
        VALUES ('global', ?, ?)
        ON CONFLICT(key) DO UPDATE SET
          valueJson = excluded.valueJson,
          updatedAtIso = excluded.updatedAtIso
      `).run(JSON.stringify(merged), nowIso);
      broadcastServerEvent("delivery:settings-updated", { settings: merged });
      res.json({ ok: true, settings: merged });
    } catch {
      res.status(500).json({ error: "Could not save delivery settings." });
    }
  });
  function normalizeTwaPackageName(raw) {
    const clean = String(raw || "").trim();
    return /^[a-zA-Z0-9_]+(\.[a-zA-Z0-9_]+)+$/.test(clean) ? clean : "";
  }
  function normalizeTwaSha256(raw) {
    const clean = String(raw || "").trim().toUpperCase();
    if (/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(clean)) return clean;
    const hexOnly = clean.replace(/[^0-9A-F]/g, "");
    if (hexOnly.length === 64) {
      return hexOnly.match(/.{2}/g)?.join(":") || "";
    }
    return "";
  }
  function getSavedTwaAssetLinks(settings) {
    const raw = settings.twaAssetLinks;
    if (!Array.isArray(raw)) return [];
    const seen = /* @__PURE__ */ new Set();
    const out = [];
    for (const item of raw) {
      if (!item || typeof item !== "object") continue;
      const pkg = normalizeTwaPackageName(String(item.packageName || ""));
      const sha = normalizeTwaSha256(String(item.sha256 || ""));
      if (!pkg && !sha) continue;
      const key = `${pkg}|${sha}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ packageName: pkg, sha256: sha });
    }
    return out;
  }
  function buildResolvedAssetLinksStatements(settings) {
    const defaultPackages = [
      "smartchoiceservice.app",
      "app.smartchoiceservice",
      "com.smartchoiceservice.app",
      "com.smartchoice.services",
      "app.run.europe_west2.ais_pre_2li6yb5clvvu3cag6htyny_281598140875.twa"
    ];
    const rawPackages = String(process.env.PLAY_PACKAGE_NAME || "").trim();
    const envPackages = rawPackages ? rawPackages.split(",").map((p) => normalizeTwaPackageName(p)).filter(Boolean) : [];
    const defaultFingerprints = [
      "1D:BA:04:9B:52:3C:3A:0A:E7:80:0D:BB:9B:BF:01:C1:69:A3:DB:26:98:6D:E1:59:16:E9:2C:1F:FD:10:9E:54"
    ];
    const rawFingerprints = String(process.env.PLAY_SHA256_FINGERPRINTS || "").trim();
    const envFingerprints = rawFingerprints ? rawFingerprints.split(",").map((fp) => normalizeTwaSha256(fp)).filter(Boolean) : [];
    const saved = getSavedTwaAssetLinks(settings);
    const savedPackages = saved.map((s) => s.packageName).filter(Boolean);
    const savedFingerprints = saved.map((s) => s.sha256).filter(Boolean);
    const packages = Array.from(/* @__PURE__ */ new Set([...savedPackages, ...envPackages, ...defaultPackages]));
    const fingerprints = Array.from(
      /* @__PURE__ */ new Set([...savedFingerprints, ...envFingerprints, ...defaultFingerprints])
    );
    return packages.map((pkg) => ({
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: pkg,
        sha256_cert_fingerprints: fingerprints
      }
    }));
  }
  app.get("/api/admin/assetlinks", (req, res) => {
    const authUser = verifyAdminPortalToken(req);
    if (!authUser) {
      res.status(401).json({ error: "Unauthorized admin session." });
      return;
    }
    const settings = getSettings();
    res.json({
      ok: true,
      entries: getSavedTwaAssetLinks(settings),
      statements: buildResolvedAssetLinksStatements(settings)
    });
  });
  app.post("/api/admin/assetlinks", (req, res) => {
    const authUser = verifyAdminPortalToken(req);
    if (!authUser || !["super_admin", "sub_admin", "admin"].includes(authUser.role)) {
      res.status(403).json({ error: "Super Admin authentication required to update Asset Links." });
      return;
    }
    const body = req.body || {};
    const nextEntries = [];
    const seen = /* @__PURE__ */ new Set();
    const pushEntry = (pkgRaw, shaRaw) => {
      const pkg = normalizeTwaPackageName(pkgRaw);
      const sha = normalizeTwaSha256(shaRaw);
      if (!pkg && !sha) return;
      const key = `${pkg}|${sha}`;
      if (seen.has(key)) return;
      seen.add(key);
      nextEntries.push({ packageName: pkg, sha256: sha });
    };
    if (typeof body.rawAssetLinksJson === "string" && body.rawAssetLinksJson.trim()) {
      try {
        const parsed = JSON.parse(body.rawAssetLinksJson.trim());
        const arr = Array.isArray(parsed) ? parsed : [parsed];
        for (const item of arr) {
          if (!item || typeof item !== "object") continue;
          const target = item.target;
          if (!target) continue;
          const pkg = String(target.package_name || "");
          const fps = Array.isArray(target.sha256_cert_fingerprints) ? target.sha256_cert_fingerprints : [];
          if (fps.length === 0 && pkg) {
            pushEntry(pkg, "");
          } else {
            for (const fp of fps) {
              pushEntry(pkg, String(fp || ""));
            }
          }
        }
      } catch {
        res.status(400).json({ error: "Invalid assetlinks.json format. Please paste valid JSON from PWABuilder." });
        return;
      }
    }
    if (Array.isArray(body.entries)) {
      for (const e of body.entries) {
        if (!e) continue;
        pushEntry(String(e.packageName || ""), String(e.sha256 || ""));
      }
    }
    if (body.packageName || body.sha256) {
      pushEntry(String(body.packageName || ""), String(body.sha256 || ""));
    }
    if (nextEntries.length === 0) {
      res.status(400).json({ error: "Please provide a valid Android Package Name or SHA-256 fingerprint." });
      return;
    }
    const settings = getSettings();
    const existing = getSavedTwaAssetLinks(settings);
    const mergedMap = /* @__PURE__ */ new Map();
    for (const item of [...existing, ...nextEntries]) {
      mergedMap.set(`${item.packageName}|${item.sha256}`, item);
    }
    settings.twaAssetLinks = Array.from(mergedMap.values());
    saveSettings(settings);
    res.json({
      ok: true,
      entries: settings.twaAssetLinks,
      statements: buildResolvedAssetLinksStatements(settings)
    });
  });
  app.get("/.well-known/assetlinks.json", (_req, res) => {
    const settings = getSettings();
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Cache-Control", "no-cache");
    res.json(buildResolvedAssetLinksStatements(settings));
  });
  app.get(["/privacy-policy", "/privacy"], (_req, res) => {
    const supportEmail = "support@smartchoiceservices.app";
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Privacy Policy \u2014 Smart Choice Services</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 780px; margin: 0 auto; padding: 32px 20px; line-height: 1.6; color: #0f172a; background: #f8fafc; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 28px; box-shadow: 0 4px 20px rgba(15,23,42,.05); }
    h1 { margin-top: 0; font-size: 1.75rem; }
    h2 { font-size: 1.15rem; margin-top: 24px; color: #1e293b; }
    p, li { color: #334155; }
    a { color: #0284c7; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Privacy Policy \u2014 Smart Choice Services</h1>
    <p><strong>Effective Date:</strong> December 1, 2026</p>
    <p>Smart Choice Services respects your privacy and protects your personal information when you use our multi-service platform (Eats, Spa Center, Mart, Smart Drive, Taxi, Delivery, Marketplace, and Home Services).</p>
    <h2>1. Information We Collect</h2>
    <ul>
      <li><strong>Account &amp; Verification Data:</strong> Name, phone number (verified via SMS OTP), email address (via Google Sign-In or account registration), and profile photo.</li>
      <li><strong>Location Data:</strong> Pickup, drop-off, and live delivery/ride tracking coordinates via Google Maps (only when permitted and while using booking/tracking features).</li>
      <li><strong>Order &amp; Transaction Data:</strong> Booking history, service items, wallet/payment status, and in-order support chat messages.</li>
      <li><strong>Partner Verification Data:</strong> Vehicle details and verification documents submitted voluntarily by registered service partners.</li>
    </ul>
    <h2>2. How We Use Information</h2>
    <p>We use your information strictly to verify accounts, match nearby partners, calculate routes/fares, process orders, show live order status, and prevent fraud.</p>
    <h2>3. Data Security &amp; Third-Party Services</h2>
    <p>Authentication and cloud synchronization use Google Firebase and Google Maps Platform over encrypted HTTPS connections. We do not sell your personal information to third parties.</p>
    <h2>4. Account Deletion &amp; Contact</h2>
    <p>You may request account or data deletion at any time by contacting <a href="mailto:${supportEmail}">${supportEmail}</a> or returning to the <a href="/">Smart Choice Services App</a>.</p>
  </div>
</body>
</html>`);
  });
  app.get("/terms", (_req, res) => {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Terms of Service \u2014 Smart Choice Services</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 780px; margin: 0 auto; padding: 32px 20px; line-height: 1.6; color: #0f172a; background: #f8fafc; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 28px; box-shadow: 0 4px 20px rgba(15,23,42,.05); }
    h1 { margin-top: 0; font-size: 1.75rem; }
    h2 { font-size: 1.15rem; margin-top: 24px; color: #1e293b; }
    p { color: #334155; }
    a { color: #0284c7; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Terms of Service \u2014 Smart Choice Services</h1>
    <p>By accessing or placing orders through Smart Choice Services, you agree to provide accurate contact and location details, follow sequential order confirmation steps, and respect partner and customer safety guidelines.</p>
    <h2>Orders, Payments &amp; Cancellations</h2>
    <p>Fares and totals are calculated transparently prior to checkout. Completed or delivered orders cannot be reversed after final confirmation.</p>
    <p><a href="/">Back to Smart Choice Services</a></p>
  </div>
</body>
</html>`);
  });
  app.get(["/healthz", "/api/health"], (_req, res) => {
    res.status(200).json({ ok: true, status: "healthy" });
  });
  const httpServer = http.createServer(app);
  const distDir = path.resolve(process.cwd(), "dist");
  const distIndexPath = path.join(distDir, "index.html");
  const isProductionRuntime = process.env.NODE_ENV === "production";
  const mountProductionStatic = () => {
    if (fs.existsSync(distIndexPath)) {
      app.use(
        express.static(distDir, {
          setHeaders(res, filePath) {
            if (filePath.endsWith("sw.js") || filePath.endsWith("manifest.webmanifest")) {
              res.setHeader("Cache-Control", "no-cache");
            }
          }
        })
      );
      app.get("*", (req, res, next) => {
        if (req.path.startsWith("/api/")) return next();
        res.sendFile(distIndexPath, (err) => {
          if (err && !res.headersSent) {
            res.status(200).send("Smart Choice Services is running.");
          }
        });
      });
    } else {
      app.get("/", (_req, res) => {
        res.status(200).send("Smart Choice Services server is running.");
      });
    }
  };
  if (!isProductionRuntime) {
    try {
      const { createServer: createViteServer } = await import("vite");
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          ws: { server: httpServer }
        },
        appType: "spa"
      });
      app.use(vite.middlewares);
    } catch {
      mountProductionStatic();
    }
  } else {
    mountProductionStatic();
  }
  setInterval(() => {
    try {
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const settings = getSettings();
      const baseRadiusKm = clampSearchRadiusKm(settings.masterConfig?.driverSearchRadiusKm, 20);
      const pendingDriveRows = db.prepare("SELECT * FROM orders WHERE status = 'pending'").all();
      const escalatedDriveIds = /* @__PURE__ */ new Set();
      for (const row of pendingDriveRows) {
        const ordId = String(row.id || "");
        if (!ordId) continue;
        const dispatchTs = Date.parse(String(row.lastDispatchedAt || row.createdAt || ""));
        if (!Number.isFinite(dispatchTs) || nowMs - dispatchTs < 3e4) continue;
        escalatedDriveIds.add(ordId);
        const prevRejected = parseRejectedDriverIds(row.rejectedDriverIds);
        const curDriver = String(row.driverId || "").trim();
        const nextRejected = curDriver && !prevRejected.includes(curDriver) ? [...prevRejected, curDriver] : prevRejected;
        const nextMatch = findBestDriverWithRadiusExpansion({
          vehicleType: String(row.vehicleType || "pickup1ton"),
          pickupLat: Number(row.pickupLat) || 25.2048,
          pickupLng: Number(row.pickupLng) || 55.2708,
          initialRadiusKm: baseRadiusKm,
          countryCode: String(row.regionCode || "ae"),
          pickupCity: extractCityFromText(String(row.pickup || "")),
          excludeDriverIds: nextRejected
        });
        if (nextMatch) {
          db.prepare(`
            UPDATE orders SET
              driverId = ?,
              driverName = ?,
              plateNumber = ?,
              matchedRadiusKm = ?,
              driverDistanceKm = ?,
              rejectedDriverIds = ?,
              lastDispatchedAt = ?
            WHERE id = ? AND status = 'pending'
          `).run(
            String(nextMatch.driver.id),
            String(nextMatch.driver.name || "Driver"),
            String(nextMatch.driver.plateNumber || "48210 AD"),
            nextMatch.matchedRadiusKm,
            nextMatch.driverDistanceKm,
            JSON.stringify(nextRejected),
            nowIso,
            ordId
          );
          const updatedRow = db.prepare("SELECT * FROM orders WHERE id = ?").get(ordId);
          if (updatedRow) {
            void notifyDriverNewOrderOffAppAndLive({
              driver: nextMatch.driver,
              order: updatedRow,
              settings
            });
          }
        } else {
          db.prepare("UPDATE orders SET lastDispatchedAt = ? WHERE id = ? AND status = 'pending'").run(nowIso, ordId);
        }
      }
      const pendingSvcRows = db.prepare("SELECT id, recordJson, metaJson, createdAtIso FROM service_orders WHERE bookingStatus = 'pending' AND flowStageIndex = 0").all();
      for (const sRow of pendingSvcRows) {
        if (escalatedDriveIds.has(sRow.id)) continue;
        let rec;
        try {
          rec = JSON.parse(sRow.recordJson);
        } catch {
          continue;
        }
        if (rec.sellerCustomerId) continue;
        const effSvc = String(rec.rawServiceId || rec.serviceId || "").trim().toLowerCase();
        if (effSvc !== "homeservices" && effSvc !== "taxi" && effSvc !== "drive") {
          continue;
        }
        const refTs = Date.parse(String(rec.lastDispatchedAtIso || rec.createdAtIso || sRow.createdAtIso || ""));
        if (!Number.isFinite(refTs) || nowMs - refTs < 3e4) continue;
        const prevRejected = Array.isArray(rec.rejectedPartnerIds) ? rec.rejectedPartnerIds.map(String) : [];
        const curPid = String(rec.partnerId || "").trim();
        const isPlaceholder = !curPid || curPid.startsWith("partner-") || curPid.startsWith("no-partner-");
        const nextRejected = !isPlaceholder && !prevRejected.includes(curPid) ? [...prevRejected, curPid] : prevRejected;
        const nextPartner = findBestServicePartner({
          serviceId: String(rec.serviceId || "eats"),
          rawServiceId: String(rec.rawServiceId || rec.serviceId || "eats"),
          countryCode: String(rec.countryCode || "AE"),
          city: String(rec.orderCity || ""),
          address: String(rec.customerAddress || ""),
          customerLat: typeof rec.customerLat === "number" ? rec.customerLat : void 0,
          customerLng: typeof rec.customerLng === "number" ? rec.customerLng : void 0,
          maxRadiusKm: getServiceRadiusKmServer(String(rec.rawServiceId || rec.serviceId || "eats")),
          vehicleType: typeof rec.vehicleType === "string" ? rec.vehicleType : void 0,
          specialtyHint: String(rec.category || rec.summary || ""),
          excludePartnerIds: nextRejected
        });
        const nextRec = {
          ...rec,
          rejectedPartnerIds: nextRejected,
          lastDispatchedAtIso: nowIso,
          acceptDeadlineIso: new Date(nowMs + 3e4).toISOString(),
          ...nextPartner ? {
            partnerId: nextPartner.id,
            partnerName: nextPartner.name,
            ...nextPartner.plateNumber ? { plateNumber: nextPartner.plateNumber } : {}
          } : {
            partnerId: "",
            partnerName: "Searching nearby Partner..."
          }
        };
        db.prepare(`
          UPDATE service_orders SET
            partnerId = ?,
            partnerName = ?,
            recordJson = ?,
            updatedAtIso = ?
          WHERE id = ? AND bookingStatus = 'pending' AND flowStageIndex = 0
        `).run(
          nextRec.partnerId ? String(nextRec.partnerId) : null,
          nextRec.partnerName ? String(nextRec.partnerName) : null,
          JSON.stringify(nextRec),
          nowIso,
          sRow.id
        );
        if (nextPartner || !isPlaceholder && curPid) {
          let metaParsed;
          try {
            metaParsed = sRow.metaJson ? JSON.parse(sRow.metaJson) : void 0;
          } catch {
            metaParsed = void 0;
          }
          broadcastServerEvent("service-order:updated", { order: nextRec, meta: metaParsed });
          if (nextPartner) {
            void dispatchOrderWhatsAppToMatchingPartners(nextRec);
          }
        }
      }
      const awaitingDispatchRows = db.prepare(
        "SELECT recordJson FROM delivery_dispatch_orders WHERE stage = 'awaiting_store' AND COALESCE(assignedRiderId, '') = ''"
      ).all();
      for (const dRow of awaitingDispatchRows) {
        let dispOrd;
        try {
          dispOrd = JSON.parse(dRow.recordJson);
        } catch {
          continue;
        }
        const curOfferedRider = String(dispOrd.offeredRiderId || "").trim();
        const expIso = String(dispOrd.offerExpiresAtIso || "").trim();
        if (!curOfferedRider || !expIso) continue;
        const expMs = Date.parse(expIso);
        if (!Number.isFinite(expMs) || expMs <= 0 || nowMs < expMs) continue;
        const prevRejected = Array.isArray(dispOrd.rejectedRiderIds) ? dispOrd.rejectedRiderIds.map((x) => String(x)) : [];
        const prevTimedOut = Array.isArray(dispOrd.timedOutRiderIds) ? dispOrd.timedOutRiderIds.map((x) => String(x)) : [];
        const nextTimedOut = Array.from(/* @__PURE__ */ new Set([...prevTimedOut, curOfferedRider]));
        const cc = normalizeCountryIso(String(dispOrd.countryCode || "AE"));
        const nextMatch = selectBestOnlineDeliveryRiderServer({
          countryCode: cc,
          storeLat: Number(dispOrd.storeLat) || 25.2048,
          storeLng: Number(dispOrd.storeLng) || 55.2708,
          customerLat: Number(dispOrd.customerLat) || 25.2148,
          customerLng: Number(dispOrd.customerLng) || 55.2808,
          vehicleType: dispOrd.vehicleType ? String(dispOrd.vehicleType) : void 0,
          excludeRiderIds: Array.from(/* @__PURE__ */ new Set([...prevRejected, ...nextTimedOut]))
        });
        const updatedDisp = {
          ...dispOrd,
          stage: "awaiting_store",
          status: "pending",
          assignedRiderId: "",
          assignedRiderMobile: "",
          assignedRiderPhoto: "",
          assignedRiderVehicleType: "",
          assignedRiderPlateNumber: "",
          rejectedRiderIds: prevRejected,
          timedOutRiderIds: nextTimedOut,
          offeredRiderId: nextMatch ? String(nextMatch.rider.id) : "",
          ...nextMatch?.rider.riderUid ? { offeredRiderUid: String(nextMatch.rider.riderUid) } : { offeredRiderUid: "" },
          offerExpiresAtIso: nextMatch ? new Date(nowMs + 3e4).toISOString() : "",
          needsAdminManualAssign: !nextMatch,
          assignedRiderName: nextMatch ? `Offering to ${String(nextMatch.rider.name || "Rider")}...` : "Open in New Orders List"
        };
        const persistedDisp = persistDispatchOrderServer(updatedDisp);
        broadcastServerEvent("delivery:dispatch-updated", { order: persistedDisp });
        if (nextMatch?.rider) {
          void dispatchDeliveryRiderWhatsAppOffer(persistedDisp, nextMatch.rider);
        }
        stampAssignedRiderToServiceOrderServer(persistedDisp);
      }
    } catch {
    }
  }, 5e3);
  setTimeout(() => {
    try {
      runServerSixHourDocAutoApproveSweep(false);
    } catch {
    }
  }, 3500);
  setInterval(() => {
    try {
      runServerSixHourDocAutoApproveSweep(false);
    } catch {
    }
  }, 6e4);
  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Smart Drive full-stack server running on http://0.0.0.0:${PORT}`);
  });
}
startServer();

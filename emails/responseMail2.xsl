<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet xmlns:lxslt="http://xml.apache.org/xslt"
	xmlns:xsl="http://www.w3.org/1999/XSL/Transform" version="1.0">
	<xsl:output encoding="UTF-8" indent="no"
		media-type="text/html" method="html" />
	<xsl:template match="document">
		<!--
			convertigo/C8oForms#2206 #2215 #2241 #2242 #2243: the layout settings of the Send an email step. The sequence writes
			a node only for a setting given, its value checked (js/mail_layout.js): a display true or false, an alignment left,
			center or right, a size of pixels. Read again here, so that another value is the choice of this template. Without
			any of them the e-mail is the one of before, byte for byte.
		-->
		<xsl:variable name="logo" select="normalize-space(//emailLogo)"/>
		<xsl:variable name="hasLogo" select="string-length($logo) > 0 and normalize-space(//emailShowLogo) != 'false'"/>
		<xsl:variable name="logoWidth">
			<xsl:call-template name="pixels"><xsl:with-param name="value" select="//emailLogoWidth"/></xsl:call-template>
		</xsl:variable>
		<xsl:variable name="logoHeight">
			<xsl:call-template name="pixels"><xsl:with-param name="value" select="//emailLogoHeight"/></xsl:call-template>
		</xsl:variable>
		<xsl:variable name="logoAlign">
			<xsl:call-template name="align"><xsl:with-param name="value" select="//emailLogoAlign"/></xsl:call-template>
		</xsl:variable>
		<xsl:variable name="showTitle" select="normalize-space(//emailShowTitle) != 'false'"/>
		<xsl:variable name="titleAlign">
			<xsl:call-template name="align"><xsl:with-param name="value" select="//emailTitleAlign"/><xsl:with-param name="default" select="'center'"/></xsl:call-template>
		</xsl:variable>
		<!-- the name of the application (formName) is the title unless the step gives its own (emailTitle) -->
		<xsl:variable name="titleSet" select="string-length(normalize-space(//emailTitle)) > 0"/>
		<xsl:variable name="titleSettings" select="string-length(concat(normalize-space(//emailTitle), normalize-space(//emailTitleAlign))) > 0"/>
		<xsl:variable name="showFooter" select="normalize-space(//emailShowFooter) != 'false'"/>
		<xsl:variable name="footerAlign">
			<xsl:call-template name="align"><xsl:with-param name="value" select="//emailFooterAlign"/><xsl:with-param name="default" select="'center'"/></xsl:call-template>
		</xsl:variable>
		<html>
			<head>
				<meta name="viewport" content="width=device-width" />
				<meta http-equiv="Content-Type"
					content="text/html; charset=UTF-8" />
				<title>Simple Transactional Email</title>
				<style>
					/* -------------------------------------
					INLINED WITH
					htmlemail.io/inline
					------------------------------------- */
					/*
					-------------------------------------
					RESPONSIVE AND MOBILE FRIENDLY
					STYLES
					------------------------------------- */
					@media only screen
					and (max-width: 620px) {
					table[class=body] h1 {
					font-size: 28px
					!important;
					margin-bottom: 10px !important;
					}
					table[class=body] p,
					table[class=body] ul,
					table[class=body] ol,
					table[class=body] td,
					table[class=body] span,
					table[class=body] a {
					font-size: 16px
					!important;
					}
					table[class=body] .wrapper,
					table[class=body] .article {
					padding: 10px !important;
					}
					table[class=body] .content {
					padding: 0
					!important;
					}
					table[class=body] .container {
					padding: 0 !important;
					width: 100% !important;
					}
					table[class=body] .main {
					border-left-width: 0 !important;
					border-radius: 0 !important;
					border-right-width: 0 !important;
					}
					table[class=body] .btn table {
					width: 100% !important;
					}
					table[class=body] .btn a {
					width: 100%
					!important;
					}
					table[class=body] .img-responsive {
					height: auto
					!important;
					max-width: 100% !important;
					width: auto !important;
					}
					}

					/*
					-------------------------------------
					PRESERVE THESE STYLES IN THE
					HEAD
					------------------------------------- */
					@media all {
					.ExternalClass {
					width: 100%;
					}
					.ExternalClass,
					.ExternalClass p,
					.ExternalClass span,
					.ExternalClass font,
					.ExternalClass td,
					.ExternalClass div {
					line-height: 100%;
					}
					.apple-link a {
					color:
					inherit !important;
					font-family: inherit !important;
					font-size:
					inherit !important;
					font-weight: inherit !important;
					line-height:
					inherit !important;
					text-decoration: none !important;
					}
					.btn-primary
					table td:hover {
					background-color: #34495e !important;
					}
					.btn-primary
					a:hover {
					background-color: #34495e !important;
					border-color: #34495e
					!important;
					}
					}
					.under {
						text-decoration: underline;
					}
					th, td {
					  padding: 5px;
					  text-align: left;
					}
					.group-table {
						border: 1px solid black !important;
						min-width: 100% !important;
					}
					.group-table-header {
						background-color: grey !important;
						text-align: center !important;
					}

					.group-table-data {
						border: 1px solid black !important;
						min-width: 100% !important;
					}
				</style>
			</head>

			<body class=""
				style="background-color: #f6f6f6; font-family: sans-serif; -webkit-font-smoothing: antialiased; font-size: 14px; line-height: 1.4; margin: 0; padding: 0; -ms-text-size-adjust: 100%; -webkit-text-size-adjust: 100%;">
				<table class="body"
					style="border-collapse: separate; mso-table-lspace: 0pt; mso-table-rspace: 0pt; width: 100%; background-color: #f6f6f6;"
					border="0" cellspacing="0" cellpadding="0">
					<tbody>
						<tr>
							<td
								style="font-family: sans-serif; font-size: 14px; vertical-align: top;">&#160; </td>
							<td class="container"
								style="font-family: sans-serif; font-size: 14px; vertical-align: top; display: block; margin: 0 auto; max-width: 580px; padding: 10px; width: 580px;">
								<div class="content"
									style="box-sizing: border-box; display: block; margin: 0 auto; max-width: 580px; padding: 10px;">
									<!-- BODY -->
									<table class="main"
										style="border-collapse: separate; mso-table-lspace: 0pt; mso-table-rspace: 0pt; width: 100%; background: #ffffff; border-radius: 3px;"><!-- START MAIN CONTENT AREA -->
										<tbody>
											<tr>
												<td class="wrapper"
													style="font-family: sans-serif; font-size: 14px; vertical-align: top; box-sizing: border-box; padding: 20px;">
													<table
														style="border-collapse: separate; mso-table-lspace: 0pt; mso-table-rspace: 0pt; width: 100%;"
														border="0" cellspacing="0" cellpadding="0">
														<tbody>
															<tr>
																<td
																	style="font-family: sans-serif; font-size: 14px; vertical-align: top;">
																		<xsl:choose>
																			<!--
																				the logo of the « Email header logo » setting (emailLogo) left of the title, the name of the
																				application (formName), in a table and with an height attribute: Outlook ignores display:flex
																				and the size of an image given in CSS. 40 px high by default, the width follows the height.
																			-->
																			<xsl:when test="$hasLogo and $showTitle and string-length($logoAlign) = 0">
																				<table border="0" cellspacing="0" cellpadding="0" role="presentation"
																					style="border-collapse: collapse; mso-table-lspace: 0pt; mso-table-rspace: 0pt; width: 100%;">
																					<tbody>
																						<tr>
																							<td style="vertical-align: middle; padding: 0 10px 0 0;">
																								<xsl:call-template name="logo">
																									<xsl:with-param name="src" select="$logo"/>
																									<xsl:with-param name="width" select="$logoWidth"/>
																									<xsl:with-param name="height" select="$logoHeight"/>
																									<xsl:with-param name="display" select="'block'"/>
																								</xsl:call-template>
																							</td>
																							<td style="vertical-align: middle; text-align: {$titleAlign}; width: 100%;">
																								<h1><xsl:call-template name="title"/></h1>
																							</td>
																						</tr>
																					</tbody>
																				</table>
																			</xsl:when>
																			<!-- the logo on its own line (its alignment given, or no title), the title under it -->
																			<xsl:when test="$hasLogo">
																				<xsl:variable name="align">
																					<xsl:choose>
																						<xsl:when test="string-length($logoAlign) > 0"><xsl:value-of select="$logoAlign"/></xsl:when>
																						<xsl:otherwise>left</xsl:otherwise>
																					</xsl:choose>
																				</xsl:variable>
																				<table border="0" cellspacing="0" cellpadding="0" role="presentation" width="100%"
																					style="border-collapse: collapse; mso-table-lspace: 0pt; mso-table-rspace: 0pt; width: 100%;">
																					<tbody>
																						<tr>
																							<td align="{$align}" style="vertical-align: middle; text-align: {$align};">
																								<xsl:call-template name="logo">
																									<xsl:with-param name="src" select="$logo"/>
																									<xsl:with-param name="width" select="$logoWidth"/>
																									<xsl:with-param name="height" select="$logoHeight"/>
																									<xsl:with-param name="display" select="'inline-block'"/>
																								</xsl:call-template>
																							</td>
																						</tr>
																						<xsl:if test="$showTitle">
																							<tr>
																								<td align="{$titleAlign}" style="vertical-align: middle; text-align: {$titleAlign};">
																									<h1 style="text-align: {$titleAlign};"><xsl:call-template name="title"/></h1>
																								</td>
																							</tr>
																						</xsl:if>
																					</tbody>
																				</table>
																			</xsl:when>
																			<!-- without a logo nor a title setting, the name of the application (formName) centered, as before -->
																			<xsl:when test="$showTitle and not($titleSettings)">
																				<div style="display:flex; align-items: center;">
																					<div style="margin: 0 auto; flex-grow: 1; text-align: center;">
																						<h1><xsl:value-of select="//formName"/></h1>
																					</div>
																				</div>
																			</xsl:when>
																			<xsl:when test="$showTitle">
																				<table border="0" cellspacing="0" cellpadding="0" role="presentation" width="100%"
																					style="border-collapse: collapse; mso-table-lspace: 0pt; mso-table-rspace: 0pt; width: 100%;">
																					<tbody>
																						<tr>
																							<td align="{$titleAlign}" style="vertical-align: middle; text-align: {$titleAlign};">
																								<h1 style="text-align: {$titleAlign};"><xsl:call-template name="title"/></h1>
																							</td>
																						</tr>
																					</tbody>
																				</table>
																			</xsl:when>
																		</xsl:choose>
																		<!-- the subtitle (emailBodyTitle), plain text, only when given -->
																		<xsl:if test="string-length(normalize-space(//emailBodyTitle)) > 0">
																			<h2 style="text-align: {$titleAlign};"><xsl:value-of select="normalize-space(//emailBodyTitle)"/></h2>
																		</xsl:if>
																	<!-- displays form's email body define by user in the form -->			
																	<xsl:value-of disable-output-escaping="yes" select="//emailBodyPrefix"/>
																	<!-- displays the form's response resume automatically generated -->	
																	<xsl:value-of select="//tableBody" disable-output-escaping="yes" />
																</td>
															</tr>
														</tbody>
													</table>
												</td>
											</tr>
										</tbody>
									</table>
									<!-- END BODY -->

								<!-- FOOTER: the footer of the step (emailFooter, HTML cleaned by the sequence) instead of the one of Convertigo; none when hidden -->
								<xsl:if test="$showFooter">
									<br /><br /><br />
									<xsl:choose>
										<xsl:when test="string-length(normalize-space(//emailFooter)) > 0">
											<div class="footer"
												style="clear: both; margin-top: 10px; text-align: {$footerAlign}; width: 100%;">
												<table border="0" cellspacing="0" cellpadding="0" role="presentation" width="100%"
													style="border-collapse: collapse; mso-table-lspace: 0pt; mso-table-rspace: 0pt; width: 100%;">
													<tbody>
														<tr>
															<td align="{$footerAlign}"
																style="font-family: sans-serif; font-size: 12px; line-height: 1.4; color: #666666; text-align: {$footerAlign}; padding: 10px;">
																<xsl:value-of select="//emailFooter" disable-output-escaping="yes"/>
															</td>
														</tr>
													</tbody>
												</table>
											</div>
										</xsl:when>
										<xsl:otherwise>
																											<div class="footer"
										style="clear: both; margin-top: 10px; text-align: {$footerAlign}; width: 100%;">
										<table
											style="border-collapse: separate; mso-table-lspace: 0pt; mso-table-rspace: 0pt; width: 100%; background-color: black;"
											border="0" cellspacing="0" cellpadding="0">
											<tbody>
												<tr>
													<td style=" padding-top: 10px; padding-left: 10px;">
														<img
															style="display: block; margin-left: auto; margin-right: auto;"
															src="https://www.convertigo.com/wp-content/themes/EightDegree/images/logo_convertigo.png"
															width="145" height="46" />
													</td>
													<td class="content-block"
														style="font-family: sans-serif; vertical-align: top; padding-bottom: 10px; padding-top: 10px; font-size: 12px; color: #999999; text-align: {$footerAlign}; width: 556px;">
														<span class="apple-link"
															style="color: #ffffff; font-size: 12px; text-align: {$footerAlign};">Convertigo forms builder is brought to you by Convertigo.SA</span>
													</td>
												</tr>
												<tr>
													<td colspan="2" class="content-block powered-by"
														style="font-family: sans-serif; vertical-align: top; padding-bottom: 10px; padding-top: 10px; font-size: 12px; color: #999999; text-align: {$footerAlign}; width: 556px;">
														<span style="color: #ffffff;">
															Please visit
															<a style="color: #ffffff;"
																href="http://www.convertigo.com">www.convertigo.com</a>
															&#160;for
															details
														</span>
													</td>
												</tr>
											</tbody>
										</table>
									</div>
										</xsl:otherwise>
									</xsl:choose>
								</xsl:if>
									<!-- END FOOTER --> <!-- END CENTERED WHITE CONTAINER -->
								</div>
							</td>
							<td
								style="font-family: sans-serif; font-size: 14px; vertical-align: top;">&#160; </td>
						</tr>
					</tbody>
				</table>

			</body>
		</html>
	</xsl:template>
	<!-- the logo: its size as attributes for Outlook and in CSS, 40 px high by default, the other side following -->
	<xsl:template name="logo">
		<xsl:param name="src"/>
		<xsl:param name="width"/>
		<xsl:param name="height"/>
		<xsl:param name="display"/>
		<!-- attributes written in this order: the HTML output of the engine writes the ones of a literal element in the
		     reverse order (style, alt, height, src); so a logo without a size is the one of before, byte for byte -->
		<img>
			<xsl:attribute name="style">
				<xsl:value-of select="concat('display: ', $display, '; ')"/>
				<xsl:choose>
					<xsl:when test="string-length($width) > 0 and string-length($height) > 0">
						<xsl:value-of select="concat('width: ', $width, 'px; height: ', $height, 'px; max-width: 100%; ')"/>
					</xsl:when>
					<xsl:when test="string-length($width) > 0">
						<xsl:value-of select="concat('width: ', $width, 'px; height: auto; max-width: 100%; ')"/>
					</xsl:when>
					<xsl:when test="string-length($height) > 0">
						<xsl:value-of select="concat('height: ', $height, 'px; width: auto; ')"/>
					</xsl:when>
					<xsl:otherwise>height: 40px; width: auto; </xsl:otherwise>
				</xsl:choose>
				<xsl:text>border: 0; outline: none; text-decoration: none;</xsl:text>
			</xsl:attribute>
			<xsl:attribute name="alt"><xsl:value-of select="normalize-space(//emailLogoAlt)"/></xsl:attribute>
			<xsl:if test="string-length($width) = 0 or string-length($height) > 0">
				<xsl:attribute name="height">
					<xsl:choose>
						<xsl:when test="string-length($height) > 0"><xsl:value-of select="$height"/></xsl:when>
						<xsl:otherwise>40</xsl:otherwise>
					</xsl:choose>
				</xsl:attribute>
			</xsl:if>
			<xsl:if test="string-length($width) > 0">
				<xsl:attribute name="width"><xsl:value-of select="$width"/></xsl:attribute>
			</xsl:if>
			<xsl:attribute name="src"><xsl:value-of select="$src"/></xsl:attribute>
		</img>
	</xsl:template>
	<!-- the title: the one of the step (emailTitle), else the name of the application (formName) -->
	<xsl:template name="title">
		<xsl:choose>
			<xsl:when test="string-length(normalize-space(//emailTitle)) > 0"><xsl:value-of select="normalize-space(//emailTitle)"/></xsl:when>
			<xsl:otherwise><xsl:value-of select="//formName"/></xsl:otherwise>
		</xsl:choose>
	</xsl:template>
	<!-- an alignment: left, center or right, else the default -->
	<xsl:template name="align">
		<xsl:param name="value"/>
		<xsl:param name="default" select="''"/>
		<xsl:variable name="v" select="normalize-space($value)"/>
		<xsl:choose>
			<xsl:when test="$v = 'left' or $v = 'center' or $v = 'right'"><xsl:value-of select="$v"/></xsl:when>
			<xsl:otherwise><xsl:value-of select="$default"/></xsl:otherwise>
		</xsl:choose>
	</xsl:template>
	<!-- a size: an integer of pixels from 1 to 600, else nothing -->
	<xsl:template name="pixels">
		<xsl:param name="value"/>
		<xsl:variable name="v" select="normalize-space($value)"/>
		<xsl:if test="string-length($v) > 0 and string-length($v) &lt;= 3 and translate($v, '0123456789', '') = '' and number($v) >= 1 and number($v) &lt;= 600">
			<xsl:value-of select="number($v)"/>
		</xsl:if>
	</xsl:template>
</xsl:stylesheet>
		